defmodule Repousse.Integrations.Helloasso do
  @moduledoc """
  Marks existing accounts as up to date when HelloAsso recorded a
  membership payment for them during the current year. Donations, event
  tickets and other forms paid to the association don't count. Gmail
  addresses match with or without dots or a "+" suffix, the way Gmail
  delivers them. Credentials stay in the environment
  (`HELLOASSO_CLIENT_ID`, `HELLOASSO_CLIENT_SECRET`). Unknown payers are
  not turned into accounts, and nobody is suspended from a partial read.

  HelloAsso asks callers to keep the refresh token and reuse it, instead of
  asking for a new client-credentials token on every click. The token pair
  lives in memory for this server process.
  """

  require Logger
  alias Repousse.Accounts.User
  alias Repousse.Repo

  def sync_current_year do
    year = Date.utc_today().year

    with {:ok, token} <- access_token(),
         {:ok, payments} <- fetch_payments(token, settings().org_slug, year) do
      payers =
        payments
        |> Enum.filter(&(membership?(&1) and paid_this_year?(&1, year)))
        |> Enum.map(&payer_email/1)
        |> Enum.reject(&is_nil/1)
        |> MapSet.new(&mailbox_key/1)

      updated =
        User
        |> Repo.all()
        |> Enum.filter(&MapSet.member?(payers, mailbox_key(&1.email)))
        |> Enum.count(&(mark_current(&1, year) == :updated))

      Logger.info("HelloAsso sync marked #{updated} existing account(s) for #{year}")
      {:ok, %{updated: updated, payments: length(payments)}}
    else
      {:error, reason} = error ->
        Logger.warning("HelloAsso sync: #{explain_error(reason)}")
        error
    end
  end

  def explain_error(:not_configured) do
    "Les identifiants API HelloAsso ne sont pas configurés sur le serveur."
  end

  def explain_error({:http, 401, detail}) do
    append("HelloAsso refuse l'identifiant. #{config_summary()}", detail)
  end

  def explain_error({:http, 404, _detail}) do
    "HelloAsso ne trouve pas l'association. Le slug attendu est « repousse » (HELLOASSO_ORG_SLUG)."
  end

  def explain_error({:http, status, detail}) when is_binary(detail) do
    "HelloAsso a refusé la synchronisation : #{detail}"
    |> then(fn message ->
      if status == 400, do: message, else: message <> " (HTTP #{status})"
    end)
  end

  def explain_error({:http, status, _detail}) do
    "HelloAsso a répondu HTTP #{status}."
  end

  def explain_error({:transport, detail}) do
    append("HelloAsso n'a pas répondu.", detail)
  end

  def explain_error(_reason) do
    "HelloAsso n'a pas répondu."
  end

  def access_token do
    config = settings()

    cond do
      blank?(config.client_id) or blank?(config.client_secret) ->
        {:error, :not_configured}

      true ->
        case cached_access() do
          {:ok, token} -> {:ok, token}
          :miss -> fetch_token(config)
        end
    end
  end

  @doc false
  def reset_cache do
    if pid = Process.whereis(__MODULE__.Cache), do: Agent.stop(pid)
    :ok
  end

  def paid_this_year?(%{"date" => date, "state" => state}, year) do
    state == "Authorized" and payment_year(date) == year
  end

  def paid_this_year?(_, _), do: false

  # Only adhesion forms count: a donation or an event ticket paid to
  # Repousse is not an adhesion. The association runs several adhesion forms
  # in a year, and one may have been made as a plain payment form: its
  # address ("adhesion-2026-…") gives it away.
  defp membership?(%{"order" => %{"formType" => "Membership"}}), do: true

  defp membership?(%{"order" => %{"formSlug" => slug}}) when is_binary(slug),
    do: String.contains?(String.downcase(slug), ["adhesion", "adherer", "adherent"])

  defp membership?(_), do: false

  @doc """
  Runs a sync unless one ended moments ago: a member who clicks "check" twice,
  or several members at once, cost HelloAsso one read.
  """
  def sync_unless_recent(seconds \\ 30) do
    now = System.system_time(:second)

    case cache_get()[:synced_at] do
      at when is_integer(at) and now - at < seconds ->
        {:ok, :recent}

      _ ->
        with {:ok, _} = ok <- sync_current_year() do
          Agent.update(__MODULE__.Cache, &Map.put(&1, :synced_at, System.system_time(:second)))
          ok
        end
    end
  end

  # Gmail delivers "lenny.demu", "lennydemu" and "lennydemu+asso" to the same
  # inbox, and members don't always type their address the same way on
  # HelloAsso and on Baobab. Other providers keep dots meaningful.
  defp mailbox_key(email) do
    email = email |> String.trim() |> String.downcase()

    case String.split(email, "@") do
      [local, domain] when domain in ["gmail.com", "googlemail.com"] ->
        [name | _] = String.split(local, "+", parts: 2)
        String.replace(name, ".", "") <> "@gmail.com"

      _ ->
        email
    end
  end

  defp fetch_token(config) do
    result =
      case cache_get()[:refresh] do
        refresh when is_binary(refresh) and refresh != "" ->
          case post_form("/oauth2/token", grant_type: "refresh_token", refresh_token: refresh) do
            {:ok, %{"access_token" => _}} = ok -> ok
            _ -> credentials_grant(config)
          end

        _ ->
          credentials_grant(config)
      end

    case result do
      {:ok, %{"access_token" => token} = body} ->
        store_token(token, body)
        {:ok, token}

      error ->
        error
    end
  end

  defp credentials_grant(config) do
    post_form("/oauth2/token",
      grant_type: "client_credentials",
      client_id: config.client_id,
      client_secret: config.client_secret
    )
  end

  # This year's payments only: the walk stops after 100 pages, and years of
  # donations must not push recent adhesions out of it.
  defp fetch_payments(token, slug, year) do
    result =
      case pages(token, slug, pageSize: 20, from: "#{year}-01-01T00:00:00") do
        {:error, {:http, 400, _}} ->
          case pages(token, slug, pageSize: 20) do
            {:error, {:http, 400, _}} -> pages(token, slug, [])
            other -> other
          end

        other ->
          other
      end

    case result do
      {:error, {:http, status, _}} when status in [400, 404] ->
        case alternate_slug(token, slug) do
          {:ok, other} -> pages(token, other, pageSize: 20)
          _ -> result
        end

      other ->
        other
    end
  end

  defp pages(token, slug, params) do
    walk(token, slug, params, nil, [], MapSet.new(), 0)
  end

  defp walk(_token, _slug, _params, _continuation, acc, _seen, page) when page >= 100, do: {:ok, acc}

  defp walk(token, slug, params, continuation, acc, seen, page) do
    query =
      if is_binary(continuation) and continuation != "" do
        Keyword.put(params, :continuationToken, continuation)
      else
        params
      end

    case request(:get, "/v5/organizations/#{URI.encode(slug)}/payments", token, query) do
      {:ok, body} when is_map(body) ->
        rows = body["data"] || []
        next = get_in(body, ["pagination", "continuationToken"])

        cond do
          rows == [] ->
            {:ok, acc}

          not is_binary(next) or next == "" or MapSet.member?(seen, next) ->
            {:ok, acc ++ rows}

          true ->
            walk(token, slug, params, next, acc ++ rows, MapSet.put(seen, next), page + 1)
        end

      {:ok, _} ->
        {:ok, acc}

      error ->
        error
    end
  end

  defp alternate_slug(token, current) do
    case request(:get, "/v5/users/me/organizations", token, []) do
      {:ok, orgs} when is_list(orgs) ->
        slugs =
          for %{"organizationSlug" => slug} <- orgs,
              is_binary(slug) and slug != "" and slug != current,
              do: slug

        case slugs do
          [slug | _] -> {:ok, slug}
          [] -> :error
        end

      _ ->
        :error
    end
  end

  defp post_form(path, form) do
    config = settings()

    opts =
      [method: :post, url: config.api_base <> path, form: form, retry: false, redirect: false]
      |> Keyword.merge(req_options())

    finish(Req.request(opts))
  end

  defp request(method, path, token, params) do
    config = settings()

    opts =
      [method: method, url: config.api_base <> path, auth: {:bearer, token}, retry: false, redirect: false]
      |> maybe_params(params)
      |> Keyword.merge(req_options())

    finish(Req.request(opts))
  end

  defp maybe_params(opts, []), do: opts
  defp maybe_params(opts, params), do: Keyword.put(opts, :params, params)

  defp finish({:ok, %{status: status, body: body}}) when status in 200..299, do: {:ok, decode(body)}
  defp finish({:ok, %{status: status, body: body}}), do: {:error, {:http, status, detail(decode(body))}}
  defp finish({:error, reason}), do: {:error, {:transport, transport_message(reason)}}

  defp req_options, do: Application.get_env(:repousse, :helloasso_req_options, [])

  defp decode(body) when is_map(body) or is_list(body), do: body

  defp decode(body) when is_binary(body) do
    case Jason.decode(body) do
      {:ok, decoded} -> decoded
      _ -> body
    end
  end

  defp decode(body), do: body

  defp detail(%{"errors" => errors}) when is_list(errors) do
    errors
    |> Enum.map(fn
      %{"message" => text} when is_binary(text) -> text
      _ -> nil
    end)
    |> Enum.reject(&is_nil/1)
    |> Enum.join(" ")
    |> readable()
  end

  defp detail(%{"error_description" => text}) when is_binary(text), do: readable(text)
  defp detail(%{"error" => text}) when is_binary(text), do: readable(text)
  defp detail(%{"message" => text}) when is_binary(text), do: readable(text)
  defp detail(text) when is_binary(text), do: readable(text)
  defp detail(_), do: nil

  defp readable(text) when is_binary(text) do
    text = String.trim(text)

    cond do
      text == "" -> nil
      String.contains?(text, "<") -> nil
      String.length(text) > 240 -> String.slice(text, 0, 240)
      true -> text
    end
  end

  defp readable(_), do: nil

  defp transport_message(%{reason: reason}) when is_atom(reason), do: Atom.to_string(reason)
  defp transport_message(reason) when is_atom(reason), do: Atom.to_string(reason)
  defp transport_message(_), do: nil

  defp append(base, nil), do: base
  defp append(base, detail), do: base <> " (" <> detail <> ")"

  defp store_token(token, body) do
    refresh = Map.get(body, "refresh_token") || cache_get()[:refresh]
    ttl = max(expires_in(body) - 60, 30)

    cache_put(%{
      access: token,
      refresh: refresh,
      expires_at: System.system_time(:second) + ttl
    })
  end

  defp expires_in(%{"expires_in" => seconds}) when is_integer(seconds), do: seconds

  defp expires_in(%{"expires_in" => seconds}) when is_binary(seconds) do
    case Integer.parse(seconds) do
      {number, _} -> number
      _ -> 1800
    end
  end

  defp expires_in(_), do: 1800

  defp cached_access do
    now = System.system_time(:second)

    case cache_get() do
      %{access: token, expires_at: expires_at} when is_binary(token) and expires_at > now -> {:ok, token}
      _ -> :miss
    end
  end

  defp cache_get do
    ensure_cache()
    Agent.get(__MODULE__.Cache, & &1)
  end

  defp cache_put(state) do
    ensure_cache()
    Agent.update(__MODULE__.Cache, fn _ -> state end)
  end

  # Unlinked on purpose: a request process must not take the token cache
  # down with it when the response has been sent.
  defp ensure_cache do
    case Agent.start(fn -> %{} end, name: __MODULE__.Cache) do
      {:ok, pid} -> pid
      {:error, {:already_started, pid}} -> pid
    end
  end

  defp payment_year(<<year::binary-size(4), "-", _::binary>>) do
    case Integer.parse(year) do
      {number, _} -> number
      _ -> nil
    end
  end

  defp payment_year(_), do: nil

  defp payer_email(%{"payer" => %{"email" => email}}) when is_binary(email) and email != "" do
    String.downcase(String.trim(email))
  end

  defp payer_email(%{"user" => %{"email" => email}}) when is_binary(email) and email != "" do
    String.downcase(String.trim(email))
  end

  defp payer_email(_), do: nil

  defp mark_current(%User{} = user, year) do
    changeset = User.sync_changeset(user, %{email: user.email, membership_year: year})

    case Repo.update(changeset) do
      {:ok, _} -> :updated
      _ -> :error
    end
  end

  def from_system_env do
    legacy_url = present_env("HELLOASSO_API_URL")

    %{
      api_base: present_env("HELLOASSO_API_BASE") || url_or_nil(legacy_url) || "https://api.helloasso.com",
      org_slug: present_env("HELLOASSO_ORG_SLUG") || "repousse",
      client_id: present_env("HELLOASSO_CLIENT_ID") || id_or_nil(legacy_url),
      client_secret: present_env("HELLOASSO_CLIENT_SECRET") || present_env("HELLOASSO_API_KEY")
    }
  end

  def log_configuration do
    Logger.info("HelloAsso: #{config_summary()}")
  end

  def config_summary do
    config = settings()

    "serveur #{config.api_base}, association #{config.org_slug}, identifiant #{presence(config.client_id)}, secret #{presence(config.client_secret)}. Clé de production sur https://api.helloasso.com, pas la clé de test."
  end

  defp settings do
    raw = Application.get_env(:repousse, :helloasso, [])
    env = from_system_env()
    base = clean(raw[:api_base]) || env.api_base

    %{
      client_id: clean(raw[:client_id]) || env.client_id,
      client_secret: clean(raw[:client_secret]) || env.client_secret,
      api_base: String.trim_trailing(base, "/"),
      org_slug: clean(raw[:org_slug]) || env.org_slug
    }
  end

  defp present_env(name) do
    case System.get_env(name) do
      value when is_binary(value) ->
        value = value |> String.trim() |> unwrap_quotes() |> String.trim()
        if value == "", do: nil, else: value

      _ ->
        nil
    end
  end

  defp url_or_nil("http://" <> _ = url), do: url
  defp url_or_nil("https://" <> _ = url), do: url
  defp url_or_nil(_), do: nil

  defp id_or_nil(nil), do: nil
  defp id_or_nil("http://" <> _), do: nil
  defp id_or_nil("https://" <> _), do: nil
  defp id_or_nil(value), do: value

  defp presence(nil), do: "absent"
  defp presence(value) when is_binary(value), do: "présent (#{String.length(value)} caractères)"

  defp clean(nil), do: nil

  defp clean(value) when is_binary(value) do
    value
    |> String.trim()
    |> unwrap_quotes()
    |> String.trim()
    |> empty_to_nil()
  end

  defp clean(_), do: nil

  defp unwrap_quotes(<<char, _rest::binary>> = value) when char in [?", ?'] do
    if String.ends_with?(value, <<char>>) and byte_size(value) >= 2 do
      binary_part(value, 1, byte_size(value) - 2)
    else
      value
    end
  end

  defp unwrap_quotes(value), do: value

  defp empty_to_nil(""), do: nil
  defp empty_to_nil(value), do: value

  defp blank?(value), do: not is_binary(value) or String.trim(value) == ""
end
