defmodule Repousse.Accounts.User do
  use Ecto.Schema
  import Ecto.Changeset

  @primary_key {:id, :binary_id, autogenerate: true}
  @foreign_key_type :binary_id

  @derive {Jason.Encoder,
           only: [
             :id,
             :email,
             :first_name,
             :last_name,
             :membership_year,
             :adhesion_active,
             :status,
             :role,
             :taxon_editor,
             :handover_volunteer,
             :avatar_url,
             :profile_visibility,
             :last_seen_at,
             :profiles,
             :inserted_at,
             :updated_at
           ]}

  @roles [:member, :admin, :superadmin]
  @visibilities [:public, :private]

  schema "users" do
    field :email, :string
    field :first_name, :string
    field :last_name, :string
    field :hanko_id, :string
    field :membership_year, :integer
    field :adhesion_active, :boolean, default: false
    field :status, Ecto.Enum, values: [:active, :suspended], default: :active
    field :role, Ecto.Enum, values: @roles, default: :member
    field :taxon_editor, :boolean, default: false
    field :handover_volunteer, :boolean, default: false
    field :avatar_url, :string
    field :profile_visibility, Ecto.Enum, values: @visibilities, default: :private
    field :activation_sent_count, :integer, default: 0
    field :last_seen_at, :utc_datetime

    has_many :profiles, Repousse.Accounts.UserProfile
    has_many :nurseries, Repousse.Nurseries.Nursery
    has_many :projects, Repousse.Projects.Project, foreign_key: :owner_id
    has_many :reservations, Repousse.Distributions.Reservation
    has_many :project_members, Repousse.Projects.ProjectMember

    timestamps(type: :utc_datetime)
  end

  def changeset(user, attrs) do
    user
    |> cast(attrs, [
      :email,
      :first_name,
      :last_name,
      :hanko_id,
      :membership_year,
      :adhesion_active,
      :status,
      :last_seen_at
    ])
    |> validate_required([:email])
    |> validate_format(:email, ~r/^[^\s]+@[^\s]+\.[^\s]+$/)
    |> unique_constraint(:email)
    |> unique_constraint(:hanko_id)
  end

  # `status` (account moderation: active/suspended) and `adhesion_active`
  # (paid membership for the current year) are independent — a suspended
  # account isn't necessarily a lapsed member and vice versa. This sync
  # changeset only ever touches `adhesion_active`, never `status`.
  def sync_changeset(user, attrs) do
    user
    |> cast(attrs, [:email, :first_name, :last_name, :membership_year])
    |> validate_required([:email, :membership_year])
    |> validate_format(:email, ~r/^[^\s]+@[^\s]+\.[^\s]+$/)
    |> unique_constraint(:email)
    |> put_change(:adhesion_active, true)
  end

  def adhesion_changeset(user, adhesion_active?) when is_boolean(adhesion_active?) do
    change(user, adhesion_active: adhesion_active?)
  end

  def suspension_changeset(user, suspended?) do
    status = if suspended?, do: :suspended, else: :active
    change(user, status: status)
  end

  # Deliberately separate from `changeset/2` so a generic profile/account
  # update can never accidentally grant admin/superadmin — only callers that
  # explicitly go through this path (gated by `Accounts.Policy` on the
  # `:assign_role` action) can change it.
  def role_changeset(user, role) when role in @roles do
    user
    |> change(role: role)
    |> validate_inclusion(:role, @roles)
  end

  def taxon_editor_changeset(user, taxon_editor?) when is_boolean(taxon_editor?) do
    change(user, taxon_editor: taxon_editor?)
  end

  def handover_volunteer_changeset(user, handover_volunteer?) when is_boolean(handover_volunteer?) do
    change(user, handover_volunteer: handover_volunteer?)
  end

  # Deliberately separate from `changeset/2` — used by the self-service
  # `PUT /api/v1/me` endpoint, where the caller controls the request body.
  # Only name fields and the user's own visibility preference are castable
  # here so a user can never smuggle a `role`/`status`/`email` change through
  # their own profile update.
  def self_service_changeset(user, attrs) do
    user
    |> cast(attrs, [:first_name, :last_name, :profile_visibility])
    |> validate_inclusion(:profile_visibility, @visibilities)
  end

  def avatar_changeset(user, avatar_url) do
    change(user, avatar_url: avatar_url)
  end

  def roles, do: @roles
  def visibilities, do: @visibilities
end
