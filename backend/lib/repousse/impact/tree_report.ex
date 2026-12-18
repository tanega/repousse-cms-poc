defmodule Repousse.Impact.TreeReport do
  use Ecto.Schema
  import Ecto.Changeset

  @primary_key {:id, :binary_id, autogenerate: true}
  @foreign_key_type :binary_id

  @statuses [:thriving, :struggling, :dead]

  @derive {Jason.Encoder,
           only: [
             :id,
             :status,
             :survival_rate,
             :note,
             :reason,
             :project_id,
             :taxon_id,
             :author_id,
             :inserted_at,
             :updated_at
           ]}

  schema "tree_reports" do
    field :status, Ecto.Enum, values: @statuses
    # Share of the trees that took, 0 to 100. A project may hold 1000 trees:
    # one click on "they are fine" said nothing about how many.
    field :survival_rate, :integer
    field :note, :string
    field :reason, :string

    belongs_to :project, Repousse.Projects.Project
    belongs_to :taxon, Repousse.Taxa.Taxon
    belongs_to :author, Repousse.Accounts.User

    timestamps(type: :utc_datetime)
  end

  def changeset(report, attrs) do
    report
    |> cast(attrs, [:status, :survival_rate, :note, :reason, :project_id, :taxon_id, :author_id])
    |> validate_required([:project_id, :author_id])
    |> validate_number(:survival_rate, greater_than_or_equal_to: 0, less_than_or_equal_to: 100)
    |> validate_length(:note, max: 2000)
    |> require_status_or_rate()
  end

  defp require_status_or_rate(changeset) do
    if is_nil(get_field(changeset, :status)) and is_nil(get_field(changeset, :survival_rate)),
      do: add_error(changeset, :survival_rate, "Indiquez la part des arbres qui ont repris."),
      else: changeset
  end
end
