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
    json(conn, %{data: Enum.map(Academy.list_pages(), &Academy.present_page/1)})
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
          json(conn, %{data: Academy.present_page(updated)})
        end
    end
  end

  operation :create_attachment,
    summary: "Join a document (PDF, Word, image…) to an academy page",
    parameters: [slug: [in: :path, type: :string, description: "guide, tutoriel or encyclopedie"]],
    request_body:
      {"Document (multipart)", "multipart/form-data",
       %OpenApiSpex.Schema{type: :object, properties: %{file: %OpenApiSpex.Schema{type: :string, format: :binary}}}},
    responses: [created: API.object("Attachment")]

  def create_attachment(conn, %{"slug" => slug, "file" => %Plug.Upload{} = upload}) do
    if Academy.get_page(slug) do
      with {:ok, attachment} <- Academy.add_attachment(slug, upload) do
        conn |> put_status(:created) |> json(%{data: attachment})
      end
    else
      conn |> put_status(:not_found) |> json(%{error: "Page introuvable"})
    end
  end

  def create_attachment(_conn, _params), do: {:error, "Fichier `file` manquant"}

  operation :delete_attachment,
    summary: "Remove a document from an academy page",
    parameters: [id: [in: :path, type: :string, description: "Attachment ID"]],
    responses: [no_content: "Deleted"]

  def delete_attachment(conn, %{"id" => id}) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %{} = attachment <- Academy.get_attachment(uuid),
         {:ok, _} <- Academy.delete_attachment(attachment) do
      send_resp(conn, :no_content, "")
    else
      _ -> {:error, :not_found}
    end
  end
end
