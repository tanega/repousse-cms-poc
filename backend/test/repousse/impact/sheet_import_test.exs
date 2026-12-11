defmodule Repousse.Impact.SheetImportTest do
  use Repousse.DataCase, async: true

  alias Repousse.Impact.GivenTree
  alias Repousse.Impact.SheetImport
  alias Repousse.Repo

  test "campaign years before 2027 are stored without follow-up" do
    csv = """
    Année,Bénéficiaire,Code distribution,CP lieu de plantation,Département de plantation,Ville de plantation,Nom/ Prénom ,Email,Téléphone,Racines nues,Nombre,Especes,Typologie
    2023-2024,Particulier,,,,Nantes,Pierre Martin,pierre@example.com,0600000000,10,12,,Fruitiers
    2025,Particulier,,44360,,Cordemais,Anne Larcher,anne@example.com,0600000001,0,2,Noisetier,
    2027,Particulier,,,,Rezé,Lucie Bernard,lucie@example.com,,0,4,Chêne,
    """

    assert {:ok, %{imported: 3}} = SheetImport.import_csv(csv)

    trees = Repo.all(GivenTree)
    assert Enum.count(trees, &(&1.tracked == false)) == 2
    assert Enum.count(trees, &(&1.tracked == true)) == 1
    refute Enum.any?(trees, &(&1.species == nil and &1.quantity == 12))
    assert Enum.any?(trees, &(&1.species == "Fruitiers" and &1.quantity == 12 and &1.city == "Nantes" and &1.plant_category == "fruitiers"))
    assert Enum.any?(trees, &(&1.species == "Noisetier" and &1.plant_category == nil and &1.tracked == false))
    assert Enum.any?(trees, &(&1.species == "Chêne" and &1.tracked == true and &1.campaign_year == 2027))
  end

  test "a second import replaces the previous sheet" do
    first = "Année,Nombre,Especes,Ville de plantation\n2025,2,Saule,Nantes\n"
    second = "Année,Nombre,Especes,Ville de plantation\n2025,5,Frêne,Rezé\n"
    assert {:ok, _} = SheetImport.import_csv(first)
    assert {:ok, %{imported: 1}} = SheetImport.import_csv(second)
    assert [%{species: "Frêne", quantity: 5}] = Repo.all(GivenTree)
  end
end