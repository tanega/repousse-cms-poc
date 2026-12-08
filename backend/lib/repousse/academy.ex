defmodule Repousse.Academy do
  import Ecto.Query
  alias Repousse.Academy.Page
  alias Repousse.Repo

  def get_page(slug) when slug in ["guide", "tutoriel", "encyclopedie"] do
    Repo.get_by(Page, slug: slug)
  end

  def get_page(_slug), do: nil

  def list_pages do
    Repo.all(from p in Page, order_by: [asc: p.slug])
  end

  def update_page(%Page{} = page, attrs) do
    page |> Page.changeset(attrs) |> Repo.update()
  end
end
