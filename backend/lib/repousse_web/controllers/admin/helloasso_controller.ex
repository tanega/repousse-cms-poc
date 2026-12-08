defmodule RepousseWeb.Admin.HelloassoController do
  use RepousseWeb, :controller
  use OpenApiSpex.ControllerSpecs
  action_fallback RepousseWeb.FallbackController

  alias Repousse.Integrations.Helloasso
  alias RepousseWeb.OpenApiHelpers, as: API

  tags ["Admin — HelloAsso"]
  security [%{"bearerAuth" => []}]

  operation :sync,
    summary: "Mark existing accounts whose HelloAsso payment is from this year",
    responses: [ok: API.object("HelloAsso sync")]

  def sync(conn, _params) do
    case Helloasso.sync_current_year() do
      {:ok, result} ->
        json(conn, %{data: result})

      {:error, :not_configured} ->
        conn
        |> put_status(:service_unavailable)
        |> json(%{error: "Les identifiants API HelloAsso ne sont pas configurés sur le serveur."})

      {:error, reason} ->
        conn |> put_status(:bad_gateway) |> json(%{error: "HelloAsso n'a pas répondu (#{inspect(reason)})."})
    end
  end
end
