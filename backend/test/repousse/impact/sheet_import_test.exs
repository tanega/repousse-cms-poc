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

  test "reads a French Excel file: semicolons and Windows-1252" do
    csv =
      "Ann\xE9e;B\xE9n\xE9ficiaire;Nombre;Especes;Ville de plantation\r\n" <>
        "2025;\xC9cole Jules Verne;30;Ch\xEAne;Rez\xE9\r\n" <>
        "2025;Ferme des Noues;1\xA0200;Aub\xE9pine;Vertou\r\n"

    assert {:ok, %{imported: 2}} = SheetImport.import_csv(csv)

    assert [farm, tree] = Repo.all(from t in GivenTree, order_by: [desc: t.quantity])
    # A thousands separator does not cut "1 200" down to 1.
    assert farm.quantity == 1200
    assert tree.quantity == 30
    assert tree.species == "Chêne"
    assert tree.city == "Rezé"
    assert tree.beneficiary_type == "school"
  end

  test "a file without a usable row keeps the previous import" do
    assert {:ok, %{imported: 1}} = SheetImport.import_csv("Année,Nombre,Especes\n2025,4,Saule\n")

    assert {:error, :missing_quantity_column} = SheetImport.import_csv("Année,Quantité\n2025,4\n")
    assert {:error, :no_trees} = SheetImport.import_csv("Année,Nombre,Especes\n2025,,Saule\n")

    assert [%GivenTree{quantity: 4, species: "Saule"}] = Repo.all(GivenTree)
  end

  test "the beneficiary typology uses the planting projects' categories" do
    csv = """
    Année,Bénéficiaire,Typologie de bénéficiaire,Nombre,Especes,Typologie
    2025,Ferme des Noues,Une exploitation agricole,40,Charme,Arbres
    2025,Copro Les Lilas,Un jardin de copropriété,10,Pommier,Fruitiers
    2025,Mme Martin,Particulier,3,Noisetier,
    2025,Le Labo,,5,Saule,
    2025,Collectif X,Autres,2,Saule,
    """

    assert {:ok, %{imported: 5}} = SheetImport.import_csv(csv)

    types = Repo.all(GivenTree) |> Map.new(&{&1.quantity, &1.beneficiary_type})
    assert types[40] == "farmer"
    assert types[10] == "condominium"
    assert types[3] == "individual"
    # No typology: the beneficiary name is the only hint, and it says nothing.
    assert types[5] == "other"
    assert types[2] == "other"
    # A bare "Typologie" column is still the plant typology.
    assert Repo.get_by!(GivenTree, quantity: 10).plant_category == "fruitiers"
  end

  test "older sheets fall back on the Bénéficiaire column" do
    csv = "Année,Bénéficiaire,Nombre,Especes\n2024,Particulier,6,Chêne\n2024,École Simone Veil,30,Érable\n"
    assert {:ok, _} = SheetImport.import_csv(csv)

    assert Repo.get_by!(GivenTree, quantity: 6).beneficiary_type == "individual"
    assert Repo.get_by!(GivenTree, quantity: 30).beneficiary_type == "school"
  end

  test "a second import replaces the previous sheet" do
    first = "Année,Nombre,Especes,Ville de plantation\n2025,2,Saule,Nantes\n"
    second = "Année,Nombre,Especes,Ville de plantation\n2025,5,Frêne,Rezé\n"
    assert {:ok, _} = SheetImport.import_csv(first)
    assert {:ok, %{imported: 1}} = SheetImport.import_csv(second)
    assert [%{species: "Frêne", quantity: 5}] = Repo.all(GivenTree)
  end
end