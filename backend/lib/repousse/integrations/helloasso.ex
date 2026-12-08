defmodule Repousse.Integrations.Helloasso do
  @moduledoc """
  Marks existing accounts as up to date when HelloAsso recorded a payment
  for them during the current year. Credentials stay in the environment
  (`HELLOASSO_CLIENT_ID`, `HELLOASSO_CLIENT_SECRET`). Unknown payers are
  not turned into accounts, and nobody is suspended from a partial read.
  """

  import Ecto.Query
  require Logger
  alias Repousse.Accounts.User
  alias Repousse.Repo

  def sync_current_year do
    year = Date.utc_today().year

    with {:ok, token} <- access_token(),
         {:ok, payments} <- payments(token) do
      updated =
        payments
        |> Enum.filter(&paid_this_year?(&1, year))
        |> Enum.map(&payer_email/1)
        |> Enum.reject(&is_nil/1)
        |> Enum.uniq()
        |> Enum.count(&mark_current(&1, year) == :updated)

      Logger.info("HelloAsso sync marked #{updated} existing account(s) for #{year}")
      {:ok, %{updated: updated, payments: length(payments)}}
    end
  end

  def access_token do
    config = Application.get_env(:repousse, :helloasso, [])
    client_id = config[:client_id]
    client_secret = config[:client_secret]
    base = config[:api_base] || "https://api.helloasso.com"

    if blank?(client_id) or blank?(client_secret) do
      {:error, :not_configured}
    else
      body = URI.encode_query(grant_type: "client_credentials", client_id: client_id, client_secret: client_secret)

      case Req.post("#{base}/oauth2/token",
             body: body,
             headers: [{"content-type", "application/x-www-form-urlencoded"}]
           ) do
        {:ok, %{status: 200, body: %{"access_token" => token}}} -> {:ok, token}
        {:ok, %{status: status}} -> {:error, {:http_error, status}}
        {:error, reason} -> {:error, reason}
      end
    end
  end

  defp payments(token) do
    config = Application.get_env(:repousse, :helloasso, [])
    base = config[:api_base] || "https://api.helloasso.com"
    slug = config[:org_slug] || "repousse"
    collect(token, base, slug, 1, [])
  end

  defp collect(_token, _base, _slug, page, acc) when page > 20, do: {:ok, acc}

  defp collect(token, base, slug, page, acc) do
    case Req.get("#{base}/v5/organizations/#{slug}/payments",
           params: [pageIndex: page, pageSize: 100],
           headers: [{"authorization", "Bearer #{token}"}]
         ) do
      {:ok, %{status: 200, body: body}} ->
        rows = body["data"] || []
        total = get_in(body, ["pagination", "totalPages"]) || page

        if page >= total or rows == [] do
          {:ok, acc ++ rows}
        else
          collect(token, base, slug, page + 1, acc ++ rows)
        end

      {:ok, %{status: status}} ->
        {:error, {:http_error, status}}

      {:error, reason} ->
        {:error, reason}
    end
  end

  def paid_this_year?(%{"date" => date, "state" => state}, year) do
    state == "Authorized" and payment_year(date) == year
  end

  def paid_this_year?(_, _), do: false

  defp payment_year(<<year::binary-size(4), "-", _::binary>>) do
    case Integer.parse(year) do
      {number, _} -> number
      _ -> nil
    end
  end

  defp payment_year(_), do: nil

  defp payer_email(%{"payer" => %{"email" => email}}) when is_binary(email) and email != "", do: String.downcase(email)
  defp payer_email(_), do: nil

  defp mark_current(email, year) do
    user = Repo.one(from u in User, where: fragment("lower(?)", u.email) == ^String.downcase(email))

    case user do
      nil ->
        :unknown

      user ->
        case user |> User.sync_changeset(%{email: user.email, membership_year: year}) |> Repo.update() do
          {:ok, _} -> :updated
          _ -> :error
        end
    end
  end

  defp blank?(value), do: not is_binary(value) or String.trim(value) == ""
end
