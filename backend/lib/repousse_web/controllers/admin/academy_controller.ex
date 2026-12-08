defmodule RepousseWeb.Admin.AcademyController do
  use RepousseWeb, :controller
  use OpenApiSpex.ControllerSpecs
  action_fallback RepousseWeb.FallbackController

  alias Repousse.Academy
  alias RepousseWeb.OpenApiHelpers, as: API

  tags ["Admin — Academy"]
  security [%{"bearerAuth" => []}]

  operation :index,
    summary: "Academy pages the coordinators can edit",
    responses: [ok: API.object("Academy pages")]

  def index(conn, _params) do
    json(conn, %{data: Academy.list_pages()})
  end

  operation :update,
    summary: "Replace the title and body of an academy page",
    parameters: [slug: [in: :path, type: :string, description: "guide, tutoriel or encyclopedie"]],
    responses: [ok: API.object("Academy page")]

  def update(conn, %{"slug" => slug, "page" => attrs}) do
    case Academy.get_page(slug) do
      nil ->
        conn |> put_status(:not_found) |> json(%{error: "Page introuvable"})

      page ->
        with {:ok, updated} <- Academy.update_page(page, attrs) do
          json(conn, %{data: updated})
        end
    end
  end
end
