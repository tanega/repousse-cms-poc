defmodule Repousse.Repo.Migrations.CreateAcademyAttachments do
  use Ecto.Migration

  # Documents joined to the help pages (guide, tutoriel, encyclopédie): the
  # association asked for files, not only links pasted in the text.
  def change do
    create table(:academy_attachments, primary_key: false) do
      add :id, :binary_id, primary_key: true
      add :page_slug, :string, null: false
      add :name, :string, null: false
      add :url, :string, null: false, size: 1000
      add :content_type, :string
      add :size, :integer

      timestamps(type: :utc_datetime)
    end

    create index(:academy_attachments, [:page_slug])
  end
end
