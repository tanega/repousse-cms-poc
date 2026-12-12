defmodule Repousse.Accounts do
  import Ecto.Query
  alias Repousse.Auth.HankoAdmin
  alias Repousse.Integrations
  alias Repousse.Integrations.Emails
  alias Repousse.Notifications
  alias Repousse.Repo
  alias Repousse.Accounts.{User, UserProfile}
  alias Repousse.Projects.Project

  # ── User queries ──────────────────────────────────────────────────────────

  def get_user(id), do: Repo.get(User, id)
  def get_user!(id), do: Repo.get!(User, id)

  @doc """
  Preloads everything `User`'s Jason encoder derives. `profiles` is in
  `@derive`, and each profile derives `hosted_species`, so serializing a user
  without this nested preload crashes on `%Ecto.Association.NotLoaded{}`.
  Every call site that hands a user to `json/2` goes through here.
  """
  def preload_profiles(user_or_users) do
    Repo.preload(user_or_users, profiles: :hosted_species)
  end
  def get_user_by_email(email), do: Repo.get_by(User, email: email)

  @doc "Adoptants whose name or email matches, with their planting projects."
  def search_adoptants(query) when is_binary(query) do
    term = String.trim(query)
    if term == "" do
      []
    else
      like = "%#{term}%"

      users =
        from(u in User,
          join: profile in UserProfile,
          on: profile.user_id == u.id and profile.profile_type == :adoptant and profile.status == :active,
          where:
            ilike(fragment("coalesce(?, '')", u.first_name), ^like) or
              ilike(fragment("coalesce(?, '')", u.last_name), ^like) or ilike(u.email, ^like),
          limit: 8
        )
        |> Repo.all()

      ids = Enum.map(users, & &1.id)

      projects =
        from(p in Project, where: p.owner_id in ^ids and is_nil(p.archived_at), select: %{id: p.id, name: p.name, owner_id: p.owner_id})
        |> Repo.all()
        |> Enum.group_by(& &1.owner_id)

      Enum.map(users, fn user ->
        %{
          id: user.id,
          first_name: user.first_name,
          last_name: user.last_name,
          projects: Enum.map(Map.get(projects, user.id, []), &%{id: &1.id, name: &1.name})
        }
      end)
    end
  end
  def get_user_by_hanko_id(hanko_id), do: Repo.get_by(User, hanko_id: hanko_id)

  def list_users(opts \\ []) do
    User
    |> maybe_filter_status(opts[:status])
    |> maybe_filter_membership_year(opts[:year])
    |> Repo.all()
  end

  def find_or_create_by_hanko_id!(hanko_id, email) do
    case get_user_by_hanko_id(hanko_id) do
      nil -> claim_or_create_by_email!(hanko_id, email)
      user -> touch_last_seen!(user)
    end
  end

  # A ghost user (imported with no hanko_id) claims their real identity the
  # first time they log in: without this, inserting a fresh row here would
  # hit the email unique_constraint and crash on every request from them.
  defp claim_or_create_by_email!(hanko_id, email) do
    case get_user_by_email(email) do
      nil ->
        {:ok, user} =
          %User{}
          |> User.changeset(%{email: email, hanko_id: hanko_id})
          |> Repo.insert()

        check_membership(user)

      %User{hanko_id: nil} = ghost ->
        {:ok, user} = ghost |> User.changeset(%{hanko_id: hanko_id}) |> Repo.update()
        touch_last_seen!(user)

      %User{} = user ->
        raise "email #{email} already linked to a different hanko_id (existing=#{user.hanko_id}, incoming=#{hanko_id})"
    end
  end

  defp touch_last_seen!(user) do
    Repo.update!(
      User.changeset(user, %{last_seen_at: DateTime.utc_now() |> DateTime.truncate(:second)})
    )
  end

  def create_user(attrs) do
    with {:ok, user} <- %User{} |> User.changeset(attrs) |> Repo.insert() do
      {:ok, check_membership(user)}
    end
  end

  # Someone may have paid on HelloAsso before creating their account: the
  # payment notification found no account then, so HelloAsso is asked again.
  defp check_membership(user) do
    Integrations.schedule_helloasso_sync()
    user
  end

  def update_user(%User{} = user, attrs) do
    user |> User.changeset(attrs) |> Repo.update()
  end

  # Self-service update (`PUT /api/v1/me`) — scoped changeset so a member
  # can never touch role/status/email/adhesion via their own profile form.
  def update_own_profile(%User{} = user, attrs) do
    user |> User.self_service_changeset(attrs) |> Repo.update()
  end

  # `avatar_url` is set only via `update_avatar/2`, never accepted as
  # free-form text in `update_own_profile/2` — the URL always comes from a
  # file this server just uploaded to MinIO, not from arbitrary user input.
  def update_avatar(%User{} = user, avatar_url) when is_binary(avatar_url) do
    user |> User.avatar_changeset(avatar_url) |> Repo.update()
  end

  def delete_user(%User{} = user) do
    if user.hanko_id, do: HankoAdmin.delete_user(user.hanko_id)
    Repo.delete(user)
  end

  @doc """
  Creates a user backed by a Hanko identity: finds/creates the Hanko user
  first, then upserts the Postgres row with the resulting `hanko_id`. Used
  both by admin-created accounts and by the public guest signup flow.
  """
  def create_user_with_hanko(attrs, opts \\ []) do
    email = attrs["email"] || attrs[:email]

    with {:ok, hanko_id} <- HankoAdmin.create_or_find_user(email, opts),
         {:ok, user} <- create_user(Map.put(attrs, "hanko_id", hanko_id)) do
      {:ok, user}
    end
  end

  @doc """
  Guest signup entry point (public distribution form): if the email is
  already tied to an account, returns `{:existing, user}` so the caller can
  offer to log in instead of creating a duplicate. Otherwise creates the
  account (Postgres + Hanko) and sends the confirmation email.
  """
  def find_or_create_guest_by_email(email, attrs \\ %{}) do
    case get_user_by_email(email) do
      nil ->
        with {:ok, user} <-
               create_user_with_hanko(Map.put(attrs, "email", email), is_verified: false) do
          Emails.send_activation_email(user)
          {:created, user}
        end

      user ->
        {:existing, user}
    end
  end

  # ── Membership & suspension ────────────────────────────────────────────────

  def sync_member(attrs) do
    case get_user_by_email(attrs.email) do
      nil ->
        case %User{} |> User.sync_changeset(attrs) |> Repo.insert() do
          {:ok, user} -> {:ok, :created, user}
          error -> error
        end

      user ->
        case user |> User.sync_changeset(attrs) |> Repo.update() do
          {:ok, user} -> {:ok, :updated, user}
          error -> error
        end
    end
  end

  def suspend_members_without_current_year_membership(year) do
    {count, _} =
      from(u in User,
        where: u.membership_year != ^year and u.adhesion_active == true
      )
      |> Repo.update_all(set: [adhesion_active: false])

    count
  end

  def suspend_user(%User{} = user), do: user |> User.suspension_changeset(true) |> Repo.update()
  def activate_user(%User{} = user), do: user |> User.suspension_changeset(false) |> Repo.update()

  # ── Profiles ──────────────────────────────────────────────────────────────

  # `force: true` — callers like `set_profiles/2` read the list again right
  # after mutating it, and `current_user` usually arrives already preloaded.
  def list_profiles(%User{} = user) do
    Repo.preload(user, [profiles: :hosted_species], force: true).profiles
  end

  def get_profile(user_id, profile_type) do
    Repo.get_by(UserProfile, user_id: user_id, profile_type: profile_type)
  end

  @doc "Profiles the member actually holds — excludes pending and rejected requests."
  def list_active_profiles(%User{} = user) do
    Enum.filter(list_profiles(user), &(&1.status == :active))
  end

  def get_active_profile(user_id, profile_type) do
    Repo.get_by(UserProfile, user_id: user_id, profile_type: profile_type, status: :active)
  end

  def add_profile(%User{} = user, profile_type) do
    %UserProfile{}
    |> UserProfile.changeset(%{user_id: user.id, profile_type: profile_type})
    |> Repo.insert()
  end

  def remove_profile(%User{} = user, profile_type) do
    case get_profile(user.id, profile_type) do
      nil -> {:error, :not_found}
      profile -> Repo.delete(profile)
    end
  end

  def update_profile(%UserProfile{} = profile, attrs) do
    profile |> Repo.preload(:hosted_species) |> UserProfile.changeset(attrs) |> Repo.update()
  end

  @doc """
  Replaces the user's active engagement profiles with `types` (epic-03
  US-PROFIL-04). Adds the missing ones, removes the extra ones, and leaves
  already-active profiles untouched so their host-family details survive.

  Profiles needing approval (Adoptant, Famille d'accueil) can only be removed
  here, never added: members go through `request_profile/2` and a coordinator
  decides. Removing a pending or rejected profile cancels the request.

  Refuses an empty list ("au moins un profil requis"), and refuses to drop
  `host_family` while the member still has active nurseries — transferring
  those resources is US-PROFIL-05, out of scope, so we block rather than
  orphan them.
  """
  def set_profiles(%User{} = user, types) when is_list(types) do
    with {:ok, wanted} <- parse_profile_types(types),
         :ok <- validate_non_empty(wanted),
         current = list_profiles(user) |> Enum.map(& &1.profile_type),
         :ok <- validate_no_unapproved_additions(wanted -- current),
         :ok <- validate_host_family_removal(user, current, wanted) do
      Enum.each(wanted -- current, &add_profile(user, &1))
      Enum.each(current -- wanted, &remove_profile(user, &1))
      {:ok, list_profiles(user)}
    end
  end

  @doc """
  Updates the fields specific to one engagement profile — in practice the
  Famille d'accueil hosting details (epic-03 US-PROFIL-06). Creates the
  profile row if the user activated the profile but never filled it in.
  """
  def update_profile_details(%User{} = user, profile_type, attrs) do
    with {:ok, type} <- parse_profile_type(profile_type) do
      # Pending profiles stay editable: the member may complete their details
      # while an admin looks at the request.
      case get_profile(user.id, type) do
        %UserProfile{status: status} = profile when status in [:active, :pending] -> update_profile(profile, attrs)
        _ -> {:error, :profile_not_active}
      end
    end
  end

  @profile_labels %{volunteer: "Bénévole", adoptant: "Adoptant", host_family: "Famille d'accueil"}

  @doc """
  A member asks to join an engagement profile. `attrs` carries the profile's
  own details; a Famille d'accueil request must include the hosting basics
  (capacity and address) so the admin can review them before deciding.
  A Famille d'accueil request becomes `pending` and every admin is notified.
  Adoptant and Bénévole are activated straight away. A previously rejected
  request can be re-submitted.
  """
  def request_profile(%User{} = user, profile_type, attrs \\ %{}) do
    with {:ok, type} <- parse_profile_type(profile_type) do
      existing = get_profile(user.id, type)

      cond do
        not UserProfile.requires_approval?(type) and (is_nil(existing) or existing.status == :rejected) ->
          activate_open_profile(user, type, existing)

        existing && existing.status in [:pending, :active] ->
          {:error, :profile_already_requested}

        true ->
          submit_request(user, type, existing, attrs)
      end
    end
  end

  defp activate_open_profile(user, type, existing) do
    changeset =
      (existing || %UserProfile{})
      |> UserProfile.changeset(%{"user_id" => user.id, "profile_type" => Atom.to_string(type)})
      |> Ecto.Changeset.put_change(:status, :active)
      |> Ecto.Changeset.put_change(:rejection_reason, nil)

    with {:ok, profile} <- Repo.insert_or_update(changeset) do
      if type == :adoptant do
        Notifications.notify_ops(
          "Nouveau parcours adoptant",
          "#{display_name(user)} (#{user.email}) a rejoint le parcours adoptant, sans validation."
        )
      end

      {:ok, Repo.preload(profile, :hosted_species)}
    end
  end

  defp submit_request(user, type, existing, attrs) do
    attrs =
      (if is_map(attrs), do: attrs, else: %{})
      |> Map.new(fn {k, v} -> {to_string(k), v} end)
      |> Map.merge(%{"user_id" => user.id, "profile_type" => Atom.to_string(type)})

    changeset =
      (existing && Repo.preload(existing, :hosted_species) || %UserProfile{})
      |> UserProfile.request_changeset(attrs)

    with {:ok, profile} <- Repo.insert_or_update(changeset) do
      Notifications.notify_admins(%{
        type: "profile_request.created",
        title: "Nouvelle demande : #{@profile_labels[type]}",
        body: "#{display_name(user)} souhaite rejoindre le parcours #{@profile_labels[type]}.",
        link: "/admin/demandes-parcours",
        payload: %{profile_id: profile.id, user_id: user.id, profile_type: type}
      })

      Notifications.notify_ops(
        "Nouvelle demande : #{@profile_labels[type]}",
        "#{display_name(user)} (#{user.email}) souhaite rejoindre le parcours #{@profile_labels[type]}."
      )

      {:ok, Repo.preload(profile, :hosted_species)}
    end
  end

  @doc "Profile requests for coordinators, oldest first. `status` defaults to `:pending`."
  def list_profile_requests(status \\ :pending) do
    from(p in UserProfile,
      where: p.status == ^status and not is_nil(p.requested_at),
      order_by: [asc: p.requested_at],
      preload: [:user, hosted_species: :taxon]
    )
    |> Repo.all()
  end

  def count_pending_profile_requests do
    Repo.aggregate(from(p in UserProfile, where: p.status == :pending), :count)
  end

  def get_profile_request(id), do: Repo.get(UserProfile, id) |> Repo.preload([:user, hosted_species: :taxon])

  def approve_profile_request(%UserProfile{status: :pending} = profile, %User{} = admin) do
    decide(profile, :active, admin, nil)
  end

  def approve_profile_request(_profile, _admin), do: {:error, :profile_request_not_pending}

  def reject_profile_request(%UserProfile{status: :pending} = profile, %User{} = admin, reason) do
    decide(profile, :rejected, admin, blank_to_nil(reason))
  end

  def reject_profile_request(_profile, _admin, _reason), do: {:error, :profile_request_not_pending}

  defp decide(profile, status, admin, reason) do
    with {:ok, updated} <-
           profile |> UserProfile.decision_changeset(status, admin.id, reason) |> Repo.update() do
      label = @profile_labels[updated.profile_type]
      user = profile.user || get_user!(profile.user_id)

      {title, body} =
        case status do
          :active ->
            {"Votre demande est acceptée : #{label}", "Vous pouvez désormais accéder au parcours #{label}."}

          :rejected ->
            {"Votre demande n'a pas été retenue : #{label}",
             "Les administrateurs n'ont pas validé votre demande pour le parcours #{label}." <>
               if(reason, do: " Motif : #{reason}", else: "") <> " Vous pouvez effectuer une nouvelle demande."}
        end

      Notifications.notify(user, %{
        type: "profile_request.#{if status == :active, do: "approved", else: "rejected"}",
        title: title,
        body: body,
        link: "/membres/me",
        payload: %{profile_id: updated.id, profile_type: updated.profile_type, reason: reason}
      })

      {:ok, Repo.preload(updated, [:user, hosted_species: :taxon])}
    end
  end

  defp blank_to_nil(nil), do: nil

  defp blank_to_nil(reason) when is_binary(reason) do
    case String.trim(reason) do
      "" -> nil
      trimmed -> trimmed
    end
  end

  defp display_name(%User{first_name: f, last_name: l, email: email}) do
    case [f, l] |> Enum.reject(&(&1 in [nil, ""])) |> Enum.join(" ") do
      "" -> email
      name -> name
    end
  end

  def set_profile_visibility(%User{} = user, visibility) do
    user |> User.self_service_changeset(%{"profile_visibility" => visibility}) |> Repo.update()
  end

  defp parse_profile_types(types) do
    Enum.reduce_while(types, {:ok, []}, fn type, {:ok, acc} ->
      case parse_profile_type(type) do
        {:ok, parsed} -> {:cont, {:ok, [parsed | acc]}}
        error -> {:halt, error}
      end
    end)
    |> case do
      {:ok, parsed} -> {:ok, parsed |> Enum.reverse() |> Enum.uniq()}
      error -> error
    end
  end

  defp parse_profile_type(type) when is_atom(type), do: parse_profile_type(Atom.to_string(type))

  defp parse_profile_type(type) when is_binary(type) do
    case Enum.find(UserProfile.profile_types(), &(Atom.to_string(&1) == type)) do
      nil -> {:error, :invalid_profile_type}
      found -> {:ok, found}
    end
  end

  defp parse_profile_type(_), do: {:error, :invalid_profile_type}

  defp validate_no_unapproved_additions(added) do
    if Enum.any?(added, &UserProfile.requires_approval?/1),
      do: {:error, :profile_requires_approval},
      else: :ok
  end

  defp validate_non_empty([]), do: {:error, :at_least_one_profile_required}
  defp validate_non_empty(_), do: :ok

  defp validate_host_family_removal(user, current, wanted) do
    dropping_host_family? = :host_family in current and :host_family not in wanted

    case dropping_host_family? && Repousse.Nurseries.count_active_nurseries(user.id) do
      count when is_integer(count) and count > 0 -> {:error, {:nurseries_remaining, count}}
      _ -> :ok
    end
  end

  def has_role?(%User{role: role}, :superadmin), do: role == :superadmin
  def has_role?(%User{role: role}, :admin), do: role in [:admin, :superadmin]
  def has_role?(_, _), do: false

  def admin?(%User{} = user), do: has_role?(user, :admin)
  def superadmin?(%User{} = user), do: has_role?(user, :superadmin)

  def count_superadmins, do: Repo.aggregate(from(u in User, where: u.role == :superadmin), :count)

  @doc """
  Superadmin-only role grant/revoke. Refuses to demote the last remaining
  superadmin (epic-02 US-AUTH-11: "un superadmin ne peut pas se révoquer
  lui-même" / at least one superadmin must remain active).
  """
  def assign_role(%User{} = user, role) when role in [:member, :admin, :superadmin] do
    if user.role == :superadmin and role != :superadmin and count_superadmins() <= 1 do
      {:error, :last_superadmin}
    else
      user |> User.role_changeset(role) |> Repo.update()
    end
  end

  def set_taxon_editor(%User{} = user, taxon_editor?) when is_boolean(taxon_editor?) do
    user |> User.taxon_editor_changeset(taxon_editor?) |> Repo.update()
  end

  @doc "Admin grant: lets a member record handovers on distribution day."
  def set_handover_volunteer(%User{} = user, handover_volunteer?) when is_boolean(handover_volunteer?) do
    user |> User.handover_volunteer_changeset(handover_volunteer?) |> Repo.update()
  end

  # ── Private helpers ────────────────────────────────────────────────────────

  defp maybe_filter_status(query, nil), do: query
  defp maybe_filter_status(query, status), do: where(query, [u], u.status == ^status)

  defp maybe_filter_membership_year(query, nil), do: query

  defp maybe_filter_membership_year(query, year),
    do: where(query, [u], u.membership_year == ^year)
end
