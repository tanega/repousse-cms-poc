defmodule RepousseWeb.Admin.ImpactController do
  use RepousseWeb, :controller
  use OpenApiSpex.ControllerSpecs
  action_fallback RepousseWeb.FallbackController

  alias Repousse.Impact
  alias RepousseWeb.OpenApiHelpers, as: API

  tags ["Admin — Impact"]
  security [%{"bearerAuth" => []}]

  operation :show,
    summary: "Impact totals: trees given, hedges, survival rate",
    responses: [ok: API.object("Impact summary")]

  def show(conn, _params) do
    json(conn, %{data: Impact.summary(), gifts: Enum.map(Impact.list_gifts(), &Impact.present_planting/1), hedges: Enum.map(Impact.list_hedges(), &Impact.present_hedge/1)})
  end

  operation :create_gift,
    summary: "Record trees already given, outside a current distribution",
    request_body: {"Gift", "application/json", %OpenApiSpex.Schema{type: :object}},
    responses: [created: API.object("Planting")]

  def create_gift(conn, %{"gift" => attrs}) do
    with {:ok, planting} <- Impact.create_gift(attrs, conn.assigns.current_user) do
      conn |> put_status(:created) |> json(%{data: Impact.present_planting(planting)})
    end
  end

  operation :create_hedge,
    summary: "Record a planted hedge and its survival rate",
    request_body: {"Hedge", "application/json", %OpenApiSpex.Schema{type: :object}},
    responses: [created: API.object("Hedge")]

  def create_hedge(conn, %{"hedge" => attrs}) do
    with {:ok, hedge} <- Impact.create_hedge(attrs) do
      conn |> put_status(:created) |> json(%{data: Impact.present_hedge(hedge)})
    end
  end

  operation :update_hedge,
    summary: "Correct a hedge (survival rate after a hard summer, length, name…)",
    parameters: [id: [in: :path, type: :string, description: "Hedge ID"]],
    request_body: {"Hedge", "application/json", %OpenApiSpex.Schema{type: :object}},
    responses: [ok: API.object("Hedge")]

  def update_hedge(conn, %{"id" => id, "hedge" => attrs}) do
    with {:ok, hedge} <- fetch_hedge(id),
         {:ok, hedge} <- Impact.update_hedge(hedge, attrs) do
      json(conn, %{data: Impact.present_hedge(hedge)})
    end
  end

  operation :delete_hedge,
    summary: "Remove a hedge recorded twice or by mistake",
    parameters: [id: [in: :path, type: :string, description: "Hedge ID"]],
    responses: [no_content: "Deleted"]

  def delete_hedge(conn, %{"id" => id}) do
    with {:ok, hedge} <- fetch_hedge(id),
         {:ok, _} <- Impact.delete_hedge(hedge) do
      send_resp(conn, :no_content, "")
    end
  end

  defp fetch_hedge(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> if hedge = Impact.get_hedge(uuid), do: {:ok, hedge}, else: {:error, :not_found}
      :error -> {:error, :not_found}
    end
  end

  operation :import_sheet,
    summary: "Replace the historical gift list with a CSV export of the association spreadsheet",
    responses: [ok: API.object("Import result")]

  def import_sheet(conn, %{"file" => %Plug.Upload{path: path}}) do
    case path |> File.read!() |> Impact.import_sheet() do
      {:ok, result} -> json(conn, %{data: result})
      {:error, reason} -> conn |> put_status(:unprocessable_entity) |> json(%{error: import_error(reason)})
    end
  end

  # Nothing was replaced in any of these cases: the previous import stays.
  defp import_error(:empty_sheet), do: "Le fichier est vide."

  defp import_error(:missing_quantity_column),
    do: "Colonne « Nombre » introuvable sur la première ligne du fichier. Rien n'a été remplacé."

  defp import_error(:no_trees), do: "Aucune ligne avec un nombre d'arbres. Rien n'a été remplacé."
  defp import_error(_), do: "Une ligne du fichier n'a pas pu être lue. Rien n'a été remplacé."
end
