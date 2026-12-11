defmodule Repousse.Repo.Migrations.GivenTreesAndAcademyPages do
  use Ecto.Migration

  def change do
    create table(:given_trees, primary_key: false) do
      add :id, :binary_id, primary_key: true
      add :quantity, :integer, null: false
      add :species, :string
      add :campaign, :string
      add :campaign_year, :integer
      add :tracked, :boolean, null: false, default: false
      add :beneficiary_kind, :string
      add :city, :string
      add :postal_code, :string
      add :person_name, :string
      add :lat, :float
      add :lng, :float

      timestamps(type: :utc_datetime)
    end

    create index(:given_trees, [:campaign_year])
    create index(:given_trees, [:city])

    create table(:academy_pages, primary_key: false) do
      add :id, :binary_id, primary_key: true
      add :slug, :string, null: false
      add :title, :string, null: false
      add :body, :text, null: false, default: ""

      timestamps(type: :utc_datetime)
    end

    create unique_index(:academy_pages, [:slug])

    flush()

    now = DateTime.utc_now() |> DateTime.truncate(:second)

    repo().insert_all("academy_pages", [
      page("guide", "Guide", now),
      page("tutoriel", "Tutoriel", now),
      page("encyclopedie", "Encyclopédie", now)
    ])
  end

  defp page(slug, title, now) do
    %{
      id: Ecto.UUID.bingenerate(),
      slug: slug,
      title: title,
      body: "",
      inserted_at: now,
      updated_at: now
    }
  end
end
