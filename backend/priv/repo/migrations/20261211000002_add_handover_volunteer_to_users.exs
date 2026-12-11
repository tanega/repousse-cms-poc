defmodule Repousse.Repo.Migrations.AddHandoverVolunteerToUsers do
  use Ecto.Migration

  # Who may record the day's handovers. Until now any member holding the
  # volunteer profile could, and that profile activates without review, so
  # the grant moves to a flag only an admin sets (like `taxon_editor`).
  def change do
    alter table(:users) do
      add :handover_volunteer, :boolean, null: false, default: false
    end
  end
end
