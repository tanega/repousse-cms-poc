defmodule Repousse.Repo.Migrations.GuessBeneficiaryTypeOfPastGifts do
  use Ecto.Migration
  import Ecto.Query

  # Gifts imported before the "Typologie de bénéficiaire" column get the same
  # guess the import makes from "Bénéficiaire", so the Impact page shows the
  # breakdown now rather than after the next import. One update per distinct
  # label: the sheet only has a handful.
  def up do
    kinds =
      repo().all(
        from t in "given_trees",
          where: not is_nil(t.beneficiary_kind) and is_nil(t.beneficiary_type),
          distinct: true,
          select: t.beneficiary_kind
      )

    for kind <- kinds do
      type = Repousse.Impact.SheetImport.beneficiary_type(kind)

      repo().update_all(
        from(t in "given_trees", where: t.beneficiary_kind == ^kind and is_nil(t.beneficiary_type)),
        set: [beneficiary_type: type]
      )
    end
  end

  def down, do: :ok
end
