defmodule Repousse.Impact do
  @moduledoc """
  Trees already given, hedges and their survival rate, and adoptants' news
  about the trees on their planting projects.
  """
  import Ecto.Query

  alias Repousse.Accounts
  alias Repousse.Accounts.User
  alias Repousse.Distributions.Reservation
  alias Repousse.Impact.{Carbon, CommuneGeocoder, GivenTree, Hedge, ProjectPlanting, TreeReport}
  alias Repousse.Projects
  alias Repousse.Repo

  def summary do
    recorded = count_sum(ProjectPlanting)
    sheet = count_sum(GivenTree)
    untracked = count_sum(GivenTree, false)
    tracked = count_sum(GivenTree, true)
    hedge_count = Repo.aggregate(Hedge, :count, :id)

    survival =
      Repo.one(from h in Hedge, where: not is_nil(h.survival_rate), select: avg(h.survival_rate))

    carbon = Carbon.estimate(carbon_rows())
    locate_communes()
    unplaced = unplaced_communes()

    %{
      trees_given: recorded + sheet,
      sheet_untracked: untracked,
      sheet_tracked: tracked,
      hedge_count: hedge_count,
      mean_survival_rate: round_avg(survival),
      tree_reports: Repo.aggregate(TreeReport, :count, :id),
      estimated_kg: round(carbon.annual_tonnes * 1000),
      co2_annual_tonnes: carbon.annual_tonnes,
      co2_lifetime_tonnes: carbon.lifetime_tonnes,
      communes_unplaced: unplaced,
      cities: cities(),
      by_beneficiary_type: by_beneficiary_type(),
      note:
        "CO₂ Citizing, survie supposée de 100 %. Petits fruitiers et fruitiers sur 30 ans, arbustes sur 20 ans, arbres sur 100 ans. Les dons historiques sont placés au centre de la commune."
    }
  end

  def map_gifts do
    locate_communes()

    Repo.all(
      from t in GivenTree,
        where: not is_nil(t.lat) and not is_nil(t.lng) and not is_nil(t.city),
        group_by: [t.city, t.postal_code, t.lat, t.lng],
        select: %{city: t.city, postal_code: t.postal_code, lat: t.lat, lng: t.lng, quantity: sum(t.quantity)},
        order_by: [desc: sum(t.quantity)]
    )
    |> Enum.map(&Map.update!(&1, :quantity, fn qty -> to_int(qty) end))
  end

  def locate_communes(limit \\ 40) do
    pairs =
      Repo.all(
        from t in GivenTree,
          where: is_nil(t.lat) and not is_nil(t.city) and t.city != "",
          distinct: true,
          select: {t.city, t.postal_code},
          limit: ^limit
      )

    Enum.each(pairs, fn {city, postal_code} ->
      case CommuneGeocoder.locate(city, postal_code) do
        {:ok, %{lat: lat, lng: lng}} -> save_commune(city, postal_code, lat, lng)
        _ -> :ok
      end
    end)

    :ok
  end

  defp carbon_rows do
    gifts =
      Repo.all(
        from t in GivenTree,
          select: %{quantity: t.quantity, label: fragment("coalesce(?, ?)", t.plant_category, t.species)}
      )

    plantings =
      Repo.all(
        from p in ProjectPlanting,
          left_join: taxon in assoc(p, :taxon),
          left_join: category in assoc(taxon, :category),
          select: %{quantity: p.quantity, label: fragment("coalesce(?, ?)", category.name, taxon.common_name)}
      )

    gifts ++ plantings
  end

  defp unplaced_communes do
    Repo.one(
      from t in GivenTree,
        where: is_nil(t.lat) and not is_nil(t.city) and t.city != "",
        select: count(t.id)
    ) || 0
  end

  defp save_commune(city, postal_code, lat, lng) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    query =
      from t in GivenTree,
        where: t.city == ^city and is_nil(t.lat)

    query =
      if is_binary(postal_code) and postal_code != "" do
        from t in query, where: t.postal_code == ^postal_code
      else
        from t in query, where: is_nil(t.postal_code) or t.postal_code == ""
      end

    Repo.update_all(query, set: [lat: lat, lng: lng, updated_at: now])
  end

  # Trees from the spreadsheet per kind of beneficiary, largest first.
  def by_beneficiary_type do
    Repo.all(
      from t in GivenTree,
        where: not is_nil(t.beneficiary_type),
        group_by: t.beneficiary_type,
        select: %{type: t.beneficiary_type, quantity: sum(t.quantity)},
        order_by: [desc: sum(t.quantity)]
    )
    |> Enum.map(&Map.update!(&1, :quantity, fn qty -> to_int(qty) end))
  end

  def cities do
    Repo.all(
      from t in GivenTree,
        where: not is_nil(t.city),
        group_by: [t.city, t.postal_code, t.lat, t.lng],
        select: %{city: t.city, postal_code: t.postal_code, lat: t.lat, lng: t.lng, quantity: sum(t.quantity)},
        order_by: [desc: sum(t.quantity)],
        limit: 40
    )
    |> Enum.map(&Map.update!(&1, :quantity, fn qty -> to_int(qty) end))
  end

  defp count_sum(schema), do: schema |> Repo.aggregate(:sum, :quantity) |> to_int()

  defp count_sum(GivenTree, tracked) do
    Repo.one(from(t in GivenTree, where: t.tracked == ^tracked, select: sum(t.quantity))) |> to_int()
  end

  defp to_int(nil), do: 0
  defp to_int(%Decimal{} = value), do: value |> Decimal.round() |> Decimal.to_integer()
  defp to_int(value) when is_integer(value), do: value
  defp to_int(value) when is_float(value), do: round(value)

  def import_sheet(csv) when is_binary(csv), do: Repousse.Impact.SheetImport.import_csv(csv)

  def present_planting(%ProjectPlanting{} = planting) do
    %{
      id: planting.id,
      quantity: planting.quantity,
      source: planting.source,
      note: planting.note,
      planted_on: planting.planted_on,
      project_id: planting.project_id,
      taxon_id: planting.taxon_id,
      common_name: taxon_name(planting.taxon)
    }
  end

  def present_hedge(%Hedge{} = hedge) do
    %{
      id: hedge.id,
      name: hedge.name,
      length_m: hedge.length_m,
      reinforced_length_m: hedge.reinforced_length_m,
      tree_count: hedge.tree_count,
      commune: hedge.commune,
      survival_rate: hedge.survival_rate,
      planted_on: hedge.planted_on,
      notes: hedge.notes,
      taxon_id: hedge.taxon_id,
      common_name: taxon_name(hedge.taxon)
    }
  end

  def present_report(%TreeReport{} = report) do
    %{
      id: report.id,
      status: report.status,
      survival_rate: report.survival_rate,
      note: report.note,
      reason: report.reason,
      project_id: report.project_id,
      taxon_id: report.taxon_id,
      common_name: taxon_name(report.taxon),
      inserted_at: report.inserted_at
    }
  end

  def list_hedges do
    from(h in Hedge, order_by: [desc: h.inserted_at]) |> Repo.all() |> Repo.preload(:taxon)
  end

  def create_hedge(attrs) do
    %Hedge{} |> Hedge.changeset(attrs) |> Repo.insert() |> preload_taxon()
  end

  def get_hedge(id), do: Repo.get(Hedge, id)

  # Survival changes after a hard summer, and duplicates happen: the team
  # corrects or removes a hedge instead of adding a new line.
  def update_hedge(%Hedge{} = hedge, attrs) do
    hedge |> Hedge.changeset(attrs) |> Repo.update() |> preload_taxon()
  end

  def delete_hedge(%Hedge{} = hedge), do: Repo.delete(hedge)

  def list_plantings(project_id) do
    from(p in ProjectPlanting, where: p.project_id == ^project_id, order_by: [desc: p.inserted_at])
    |> Repo.all()
    |> Repo.preload(:taxon)
  end

  def list_gifts do
    from(p in ProjectPlanting, where: p.source == :historical, order_by: [desc: p.inserted_at])
    |> Repo.all()
    |> Repo.preload(:taxon)
  end

  def create_gift(attrs, %User{} = recorder) do
    attrs =
      attrs
      |> Map.new(fn {k, v} -> {to_string(k), v} end)
      |> Map.merge(%{"source" => "historical", "recorded_by_id" => recorder.id})

    %ProjectPlanting{} |> ProjectPlanting.changeset(attrs) |> Repo.insert() |> preload_taxon()
  end

  def record_distribution(%Reservation{} = reservation, items, %User{} = recorder) do
    today = Date.utc_today()

    Enum.reduce_while(items, {:ok, []}, fn %{taxon_id: taxon_id, quantity: qty}, {:ok, acc} ->
      attrs = %{
        project_id: reservation.project_id,
        taxon_id: taxon_id,
        quantity: qty,
        source: :distribution,
        planted_on: today,
        reservation_id: reservation.id,
        recorded_by_id: recorder.id
      }

      case %ProjectPlanting{} |> ProjectPlanting.changeset(attrs) |> Repo.insert() do
        {:ok, row} -> {:cont, {:ok, [row | acc]}}
        error -> {:halt, error}
      end
    end)
  end

  def list_reports(project_id) do
    from(r in TreeReport, where: r.project_id == ^project_id, order_by: [desc: r.inserted_at])
    |> Repo.all()
    |> Repo.preload(:taxon)
  end

  def create_report(%User{} = user, project_id, attrs) do
    if Accounts.admin?(user) or Projects.get_member_role(project_id, user.id) do
      attrs =
        attrs
        |> Map.new(fn {k, v} -> {to_string(k), v} end)
        |> Map.merge(%{"project_id" => project_id, "author_id" => user.id})

      %TreeReport{} |> TreeReport.changeset(attrs) |> Repo.insert() |> preload_taxon()
    else
      {:error, :unauthorized}
    end
  end

  defp taxon_name(%{common_name: name}), do: name
  defp taxon_name(_), do: nil

  defp preload_taxon({:ok, row}), do: {:ok, Repo.preload(row, :taxon)}
  defp preload_taxon(error), do: error

  defp round_avg(nil), do: nil
  defp round_avg(%Decimal{} = value), do: value |> Decimal.round(1) |> Decimal.to_float()
  defp round_avg(value) when is_float(value), do: Float.round(value, 1)
  defp round_avg(value) when is_integer(value), do: value * 1.0
end
