defmodule Repousse.Academy.Page do
  use Ecto.Schema
  import Ecto.Changeset

  @primary_key {:id, :binary_id, autogenerate: true}
  @foreign_key_type :binary_id
  @slugs ["guide", "tutoriel", "encyclopedie"]

  @derive {Jason.Encoder, only: [:id, :slug, :title, :body, :updated_at]}

  schema "academy_pages" do
    field :slug, :string
    field :title, :string
    field :body, :string, default: ""

    timestamps(type: :utc_datetime)
  end

  def slugs, do: @slugs

  def changeset(page, attrs) do
    page
    |> cast(attrs, [:slug, :title, :body])
    |> validate_required([:slug, :title])
    |> validate_inclusion(:slug, @slugs)
    |> validate_length(:body, max: 100_000)
    |> unique_constraint(:slug)
  end
end
