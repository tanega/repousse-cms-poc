defmodule Repousse.Academy.Attachment do
  use Ecto.Schema
  import Ecto.Changeset

  @primary_key {:id, :binary_id, autogenerate: true}
  @foreign_key_type :binary_id

  @derive {Jason.Encoder, only: [:id, :page_slug, :name, :url, :content_type, :size, :inserted_at]}

  schema "academy_attachments" do
    field :page_slug, :string
    # The file name as the coordinator uploaded it, shown to members.
    field :name, :string
    field :url, :string
    field :content_type, :string
    field :size, :integer

    timestamps(type: :utc_datetime)
  end

  def changeset(attachment, attrs) do
    attachment
    |> cast(attrs, [:page_slug, :name, :url, :content_type, :size])
    |> validate_required([:page_slug, :name, :url])
    |> validate_inclusion(:page_slug, Repousse.Academy.Page.slugs())
    |> validate_length(:name, max: 255)
  end
end
