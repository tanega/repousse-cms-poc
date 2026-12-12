defmodule Repousse.Repo.Migrations.UpgradeObanJobsToV14 do
  use Ecto.Migration

  # The jobs table was created at Oban's v12 schema; Oban 2.23 expects v14
  # (two indexes and the "suspended" job state, which unique jobs look at).
  def up, do: Oban.Migration.up(version: 14)
  def down, do: Oban.Migration.down(version: 13)
end
