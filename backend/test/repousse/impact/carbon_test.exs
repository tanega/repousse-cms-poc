defmodule Repousse.Impact.CarbonTest do
  use Repousse.DataCase, async: true

  alias Repousse.Impact
  alias Repousse.Impact.Carbon
  alias Repousse.Impact.GivenTree
  alias Repousse.Repo

  test "uses the Citizing coefficient for a named category" do
    assert Carbon.known_category("Fruitiers") == :fruitiers
    assert Carbon.known_category("Noisetier") == nil

    estimate = Carbon.estimate([%{quantity: 10, label: "Arbres"}])
    assert estimate.annual_tonnes == Float.round(10 * 0.031, 2)
    assert estimate.lifetime_tonnes == Float.round(10 * 3.1, 2)
  end

  test "an unknown plant uses the average of the five categories" do
    estimate = Carbon.estimate([%{quantity: 1, label: "Noisetier"}])
    assert estimate.annual_tonnes == Float.round(Carbon.annual(:inconnu), 2)
    assert estimate.lifetime_tonnes == Float.round(Carbon.lifetime(:inconnu), 2)
  end

  test "impact totals follow the category stored on an imported row" do
    %GivenTree{}
    |> GivenTree.changeset(%{quantity: 4, species: "Pommier", plant_category: "fruitiers", city: "Nantes"})
    |> Repo.insert!()

    summary = Impact.summary()
    assert summary.co2_annual_tonnes == Float.round(4 * Carbon.annual(:fruitiers), 2)
    assert summary.co2_lifetime_tonnes == Float.round(4 * Carbon.lifetime(:fruitiers), 2)
    assert summary.communes_unplaced == 1
  end
end
