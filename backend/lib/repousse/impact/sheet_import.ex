defmodule Repousse.Impact.SheetImport do
  @moduledoc """
  Reads the association's gift spreadsheet.

  Rows whose campaign ends before 2027 are stored without follow-up.
  From 2027 on, they are marked as followed. Phone numbers and email
  addresses from the sheet are not kept.
  """

  alias Repousse.Impact.GivenTree
  alias Repousse.Repo

  @tracked_from 2027

  def import_csv(binary) when is_binary(binary) do
    case parse(binary) do
      [] ->
        {:error, :empty_sheet}

      [header | rows] ->
        index = Map.new(Enum.with_index(header), fn {name, i} -> {normalize_header(name), i} end)
        trees = Enum.flat_map(rows, &row_to_attrs(&1, index))

        Repo.transaction(fn ->
          Repo.delete_all(GivenTree)

          Enum.each(trees, fn attrs ->
            %GivenTree{} |> GivenTree.changeset(attrs) |> Repo.insert!()
          end)

          %{imported: length(trees)}
        end)
    end
  end

  def campaign_year(value) when is_binary(value) do
    case Regex.scan(~r/\d{4}/, value) do
      [] -> nil
      years -> years |> List.last() |> hd() |> String.to_integer()
    end
  end

  def campaign_year(_), do: nil

  def tracked?(year) when is_integer(year), do: year >= @tracked_from
  def tracked?(_), do: false

  defp row_to_attrs(row, index) do
    quantity = cell(row, index, "nombre") |> parse_quantity()
    year = cell(row, index, "annee") |> campaign_year()
    species = present(cell(row, index, "especes"))
    typology = present(cell(row, index, "typologie"))

    if quantity < 1 do
      []
    else
      [
        %{
          quantity: quantity,
          species: species || typology,
          plant_category: category_string(typology) || category_string(species),
          campaign: present(cell(row, index, "annee")),
          campaign_year: year,
          tracked: tracked?(year),
          beneficiary_kind: present(cell(row, index, "beneficiaire")),
          city: present(cell(row, index, "ville de plantation")),
          postal_code: present(cell(row, index, "cp lieu de plantation")),
          person_name: present(cell(row, index, "nom/ prenom"))
        }
      ]
    end
  end

  defp cell(row, index, name) do
    case Map.get(index, name) do
      nil -> ""
      i -> Enum.at(row, i) || ""
    end
  end

  defp parse_quantity(value) do
    case Integer.parse(String.trim(to_string(value))) do
      {number, _} when number > 0 -> number
      _ -> 0
    end
  end

  defp present(value) do
    trimmed = value |> to_string() |> String.trim()
    if trimmed in ["", "#ERROR!"], do: nil, else: trimmed
  end

  defp category_string(label) do
    case Repousse.Impact.Carbon.known_category(label) do
      nil -> nil
      category -> Atom.to_string(category)
    end
  end

  defp normalize_header(name) do
    name
    |> String.trim()
    |> String.downcase()
    |> String.normalize(:nfd)
    |> String.replace(~r/[\x{0300}-\x{036f}]/u, "")
  end

  def parse(binary) do
    binary
    |> String.replace_prefix("\uFEFF", "")
    |> String.split(~r/\r\n|\n|\r/, trim: false)
    |> Enum.reject(&(String.trim(&1) == ""))
    |> Enum.map(&split_row/1)
  end

  defp split_row(line) do
    split_row(String.to_charlist(line), [], [], false)
  end

  defp split_row([], field, row, _quoted) do
    Enum.reverse([to_string(Enum.reverse(field)) | row])
  end

  defp split_row([?" | rest], field, row, false) do
    split_row(rest, field, row, true)
  end

  defp split_row([?", ?" | rest], field, row, true) do
    split_row(rest, [?" | field], row, true)
  end

  defp split_row([?" | rest], field, row, true) do
    split_row(rest, field, row, false)
  end

  defp split_row([?, | rest], field, row, false) do
    split_row(rest, [], [to_string(Enum.reverse(field)) | row], false)
  end

  defp split_row([char | rest], field, row, quoted) do
    split_row(rest, [char | field], row, quoted)
  end
end
