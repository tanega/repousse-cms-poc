defmodule Repousse.Academy do
  import Ecto.Query
  alias Repousse.Academy.{Attachment, Page}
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

  @doc "A page as members read it: its text and its documents."
  def present_page(%Page{} = page) do
    page
    |> Map.take([:id, :slug, :title, :body, :updated_at])
    |> Map.put(:attachments, list_attachments(page.slug))
  end

  def list_attachments(slug) do
    Repo.all(from a in Attachment, where: a.page_slug == ^slug, order_by: [asc: a.inserted_at])
  end

  def get_attachment(id), do: Repo.get(Attachment, id)

  def add_attachment(slug, %Plug.Upload{} = upload) do
    with {:ok, %{url: url, size: size}} <- Repousse.Storage.upload_academy_document(upload, slug) do
      %Attachment{}
      |> Attachment.changeset(%{
        page_slug: slug,
        name: upload.filename,
        url: url,
        content_type: upload.content_type,
        size: size
      })
      |> Repo.insert()
    end
  end

  def delete_attachment(%Attachment{} = attachment) do
    with {:ok, deleted} <- Repo.delete(attachment) do
      Repousse.Storage.delete_by_url(deleted.url)
      {:ok, deleted}
    end
  end
end
