defmodule Repousse.Impact.GivenTree do
  use Ecto.Schema
  import Ecto.Changeset

  @primary_key {:id, :binary_id, autogenerate: true}
  @foreign_key_type :binary_id

  schema "given_trees" do
    field :quantity, :integer
    field :species, :string
    field :plant_category, :string
    field :campaign, :string
    field :campaign_year, :integer
    field :tracked, :boolean, default: false
    field :beneficiary_kind, :string
    # One of the planting projects' management types, or "other".
    field :beneficiary_type, :string
    field :city, :string
    field :postal_code, :string
    field :person_name, :string
    field :lat, :float
    field :lng, :float

    timestamps(type: :utc_datetime)
  end

  def changeset(tree, attrs) do
    tree
    |> cast(attrs, [
      :quantity,
      :species,
      :plant_category,
      :campaign,
      :campaign_year,
      :tracked,
      :beneficiary_kind,
      :beneficiary_type,
      :city,
      :postal_code,
      :person_name,
      :lat,
      :lng
    ])
    |> validate_required([:quantity])
    |> validate_number(:quantity, greater_than: 0)
  end
end
