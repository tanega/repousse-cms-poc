defmodule Repousse.Impact.SheetImport do
  @moduledoc """
  Reads the association's gift spreadsheet.

  Rows whose campaign ends before 2027 are stored without follow-up.
  From 2027 on, they are marked as followed. Phone numbers and email
  addresses from the sheet are not kept.

  The file may come from Google Sheets (commas, UTF-8) or from Excel in
  French (semicolons, Windows-1252). An import replaces the previous one,
  so a file without a "Nombre" column or without any tree is refused
  before anything is deleted.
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

        cond do
          not Map.has_key?(index, "nombre") -> {:error, :missing_quantity_column}
          trees == [] -> {:error, :no_trees}
          true -> replace_all(trees)
        end
    end
  end

  defp replace_all(trees) do
    Repo.transaction(fn ->
      Repo.delete_all(GivenTree)

      Enum.each(trees, fn attrs ->
        case %GivenTree{} |> GivenTree.changeset(attrs) |> Repo.insert() do
          {:ok, _} -> :ok
          {:error, _changeset} -> Repo.rollback(:invalid_row)
        end
      end)

      %{imported: length(trees)}
    end)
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
    beneficiary = present(cell(row, index, "beneficiaire"))

    if quantity < 1 do
      []
    else
      [
        %{
          quantity: quantity,
          species: short(species || typology),
          plant_category: category_string(typology) || category_string(species),
          campaign: short(present(cell(row, index, "annee"))),
          campaign_year: year,
          tracked: tracked?(year),
          beneficiary_kind: short(beneficiary),
          # The dedicated column wins; older sheets only have "Bénéficiaire".
          beneficiary_type: beneficiary_type(present(cell(row, index, "typologie de beneficiaire")) || beneficiary),
          city: short(present(cell(row, index, "ville de plantation"))),
          postal_code: short(present(cell(row, index, "cp lieu de plantation"))),
          person_name: short(present(cell(row, index, "nom/ prenom")))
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

  # "1 200": Excel in French writes thousands with a (non-breaking) space.
  defp parse_quantity(value) do
    digits = value |> to_string() |> String.replace(~r/[\s\x{00A0}\x{202F}]/u, "")

    case Integer.parse(digits) do
      {number, _} when number > 0 -> number
      _ -> 0
    end
  end

  # Text columns hold 255 characters: a long note in a cell must not fail the import.
  defp short(nil), do: nil
  defp short(text), do: String.slice(text, 0, 255)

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
    |> fold()
    |> beneficiary_type_header()
  end

  defp fold(text) do
    text
    |> to_string()
    |> String.trim()
    |> String.downcase()
    |> String.normalize(:nfd)
    |> String.replace(~r/[\x{0300}-\x{036f}]/u, "")
  end

  # "Typologie de bénéficiaire", "Type de bénéficiaires", "Catégorie bénéficiaire"…
  # all name the same column. A bare "Typologie" stays the plant typology.
  defp beneficiary_type_header(header) do
    if Regex.match?(~r/^(typologie|type|categorie)s?\s+(de\s+|du\s+|des\s+)?benef/, header),
      do: "typologie de beneficiaire",
      else: header
  end

  # Maps the sheet's wording onto the planting projects' categories. Order
  # matters: "un jardin de copropriété" is a copropriété, not a garden.
  @beneficiary_keywords [
    {"condominium", ~w(copro)},
    {"school", ~w(ecole scolaire college lycee creche)},
    {"farmer", ~w(agricult ferme exploitation gaec maraich paysan)},
    {"public_space", ~w(public commune mairie collectivite entreprise)},
    {"collective", ~w(tiers collectif association partag comestible)},
    {"individual", ~w(particulier individuel prive)}
  ]

  def beneficiary_type(nil), do: nil

  def beneficiary_type(label) do
    folded = fold(label)

    Enum.find_value(@beneficiary_keywords, "other", fn {type, words} ->
      if Enum.any?(words, &String.contains?(folded, &1)), do: type
    end)
  end

  def parse(binary) do
    lines =
      binary
      |> to_utf8()
      |> String.replace_prefix("\uFEFF", "")
      |> String.split(~r/\r\n|\n|\r/, trim: false)
      |> Enum.reject(&(String.trim(&1) == ""))

    separator = separator(List.first(lines) || "")
    Enum.map(lines, &split_row(String.to_charlist(&1), [], [], false, separator))
  end

  # Excel in French writes "Nombre;Espèces;…": the header line tells.
  defp separator(header) do
    chars = String.to_charlist(header)
    counts = for char <- [?;, ?\t, ?,], do: {char, Enum.count(chars, &(&1 == char))}

    case Enum.max_by(counts, &elem(&1, 1)) do
      {char, count} when count > 0 -> char
      _ -> ?,
    end
  end

  # Excel in French saves CSV in Windows-1252: é is one byte, not UTF-8.
  @cp1252 %{
    0x80 => "€", 0x82 => "‚", 0x83 => "ƒ", 0x84 => "„", 0x85 => "…", 0x86 => "†", 0x87 => "‡",
    0x88 => "ˆ", 0x89 => "‰", 0x8A => "Š", 0x8B => "‹", 0x8C => "Œ", 0x8E => "Ž", 0x91 => "‘",
    0x92 => "’", 0x93 => "“", 0x94 => "”", 0x95 => "•", 0x96 => "–", 0x97 => "—", 0x98 => "˜",
    0x99 => "™", 0x9A => "š", 0x9B => "›", 0x9C => "œ", 0x9E => "ž", 0x9F => "Ÿ"
  }

  defp to_utf8(binary) do
    if String.valid?(binary) do
      binary
    else
      for <<byte <- binary>>, into: "", do: Map.get(@cp1252, byte) || <<byte::utf8>>
    end
  end

  defp split_row([], field, row, _quoted, _sep) do
    Enum.reverse([to_string(Enum.reverse(field)) | row])
  end

  defp split_row([?" | rest], field, row, false, sep) do
    split_row(rest, field, row, true, sep)
  end

  defp split_row([?", ?" | rest], field, row, true, sep) do
    split_row(rest, [?" | field], row, true, sep)
  end

  defp split_row([?" | rest], field, row, true, sep) do
    split_row(rest, field, row, false, sep)
  end

  defp split_row([char | rest], field, row, false, sep) when char == sep do
    split_row(rest, [], [to_string(Enum.reverse(field)) | row], false, sep)
  end

  defp split_row([char | rest], field, row, quoted, sep) do
    split_row(rest, [char | field], row, quoted, sep)
  end
end
