defmodule Repousse.Repo.Migrations.AddSurvivalRateToTreeReports do
  use Ecto.Migration

  # Adoptants now say how many trees took (a percentage). Older reports only
  # carry a status, and a new one may carry the rate alone.
  def change do
    alter table(:tree_reports) do
      add :survival_rate, :integer
      modify :status, :string, null: true, from: {:string, null: false}
    end
  end
end
