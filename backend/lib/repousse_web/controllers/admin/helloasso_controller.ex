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

      {:error, reason} ->
        status = if reason == :not_configured, do: :service_unavailable, else: :bad_gateway

        conn
        |> put_status(status)
        |> json(%{error: Helloasso.explain_error(reason)})
    end
  end
end
