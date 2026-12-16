defmodule Repousse.Repo.Migrations.AddBeneficiaryTypeToGivenTrees do
  use Ecto.Migration

  # The association's gift spreadsheet gets a "Typologie de bénéficiaire"
  # column using the planting projects' categories (individual, farmer,
  # school, …), so gifts and projects can be counted the same way.
  def change do
    alter table(:given_trees) do
      add :beneficiary_type, :string
    end
  end
end
