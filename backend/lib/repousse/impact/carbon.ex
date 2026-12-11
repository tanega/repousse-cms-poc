defmodule Repousse.Impact.Carbon do
  @moduledoc """
  Citizing's carbon estimate for Repousse.

  Tonnes of CO₂ per plant. The sheet assumes every planted specimen survives.
  Petits fruitiers are half a fruitier. Grimpantes, fruitiers and petits
  fruitiers are counted over 30 years, shrubs over 20, trees over 100.
  A plant that is not one of these categories uses the average of the five.
  """

  @categories [:petits_fruitiers, :grimpantes, :arbustes, :fruitiers, :arbres]

  def estimate(rows) when is_list(rows) do
    quantities = Map.new(@categories ++ [:inconnu], &{&1, 0})

    quantities =
      Enum.reduce(rows, quantities, fn row, acc ->
        quantity = quantity(row)
        category = category(label(row))
        Map.update(acc, category, quantity, &(&1 + quantity))
      end)

    annual = Enum.reduce(quantities, 0.0, fn {category, count}, sum -> sum + count * annual(category) end)
    lifetime = Enum.reduce(quantities, 0.0, fn {category, count}, sum -> sum + count * lifetime(category) end)

    %{
      annual_tonnes: round_tonnes(annual),
      lifetime_tonnes: round_tonnes(lifetime),
      by_category: quantities
    }
  end

  def annual(:petits_fruitiers), do: annual(:fruitiers) / 2
  def annual(:grimpantes), do: 28.8 / 1000 / 30
  def annual(:arbustes), do: 0.0037
  def annual(:fruitiers), do: 96.3 / 200 / 20
  def annual(:arbres), do: 0.031
  def annual(:inconnu), do: average(&annual/1)

  def lifetime(:petits_fruitiers), do: lifetime(:fruitiers) / 2
  def lifetime(:grimpantes), do: annual(:grimpantes) * 30
  def lifetime(:arbustes), do: annual(:arbustes) * 20
  def lifetime(:fruitiers), do: annual(:fruitiers) * 30
  def lifetime(:arbres), do: annual(:arbres) * 100
  def lifetime(:inconnu), do: average(&lifetime/1)

  def category(label), do: known_category(label) || :inconnu

  def known_category(nil), do: nil

  def known_category(label) when is_binary(label) do
    key =
      label
      |> String.trim()
      |> String.downcase()
      |> String.normalize(:nfd)
      |> String.replace(~r/[\x{0300}-\x{036f}]/u, "")

    cond do
      key == "" -> nil
      String.contains?(key, "pti") and String.contains?(key, "fruit") -> :petits_fruitiers
      String.contains?(key, "petit") and String.contains?(key, "fruit") -> :petits_fruitiers
      String.contains?(key, "grimpant") -> :grimpantes
      String.contains?(key, "arbuste") -> :arbustes
      String.contains?(key, "fruitier") -> :fruitiers
      key in ["arbre", "arbres"] or String.contains?(key, "arbre") -> :arbres
      String.contains?(key, "inconnu") -> :inconnu
      true -> nil
    end
  end

  def known_category(_), do: nil

  defp label(%{label: label}), do: label
  defp label(%{plant_category: category, species: species}), do: category || species
  defp label(%{plant_category: category}), do: category
  defp label(%{species: species}), do: species
  defp label(_), do: nil

  defp quantity(%{quantity: quantity}) when is_integer(quantity) and quantity > 0, do: quantity
  defp quantity(_), do: 0

  defp average(fun) do
    @categories |> Enum.map(fun) |> Enum.sum() |> Kernel./(length(@categories))
  end

  defp round_tonnes(value), do: Float.round(value * 1.0, 2)
end
