defmodule Repousse.Repo.Migrations.AddPlantCategoryToGivenTrees do
  use Ecto.Migration

  def change do
    alter table(:given_trees) do
      add :plant_category, :string
    end
  end
end
