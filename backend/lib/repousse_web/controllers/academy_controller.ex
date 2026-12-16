defmodule RepousseWeb.AcademyController do
  use RepousseWeb, :controller
  use OpenApiSpex.ControllerSpecs
  action_fallback RepousseWeb.FallbackController

  alias Repousse.Academy
  alias RepousseWeb.OpenApiHelpers, as: API

  tags ["Academy"]
  security [%{"bearerAuth" => []}]

  operation :show,
    summary: "One academy page",
    parameters: [slug: [in: :path, type: :string, description: "guide, tutoriel or encyclopedie"]],
    responses: [ok: API.object("Academy page")]

  def show(conn, %{"slug" => slug}) do
    case Academy.get_page(slug) do
      nil -> conn |> put_status(:not_found) |> json(%{error: "Page introuvable"})
      page -> json(conn, %{data: Academy.present_page(page)})
    end
  end
end
