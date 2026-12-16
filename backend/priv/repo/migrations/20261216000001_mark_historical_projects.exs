defmodule Repousse.Repo.Migrations.MarkHistoricalProjects do
  use Ecto.Migration

  # The planting projects imported from the association's spreadsheet
  # (priv/repo/import_distribution_data.exs) are the only ones created
  # without a project_members row: Projects.create_project has always added
  # the owner as admin. That signature marks them as historical, so the admin
  # list can show them apart from the projects made in Baobab.
  #
  # Their owners then get that missing admin row: without it a person from
  # the history who signs in (and claims their imported account) could not
  # see, edit or book trees for their own project, and made a new one.
  def up do
    alter table(:planting_projects) do
      add :historical, :boolean, null: false, default: false
    end

    flush()

    execute """
    UPDATE planting_projects p SET historical = true
    WHERE NOT EXISTS (SELECT 1 FROM project_members m WHERE m.project_id = p.id)
    """

    execute """
    INSERT INTO project_members (id, project_id, user_id, role, joined_at, inserted_at, updated_at)
    SELECT gen_random_uuid(), p.id, p.owner_id, 'admin', p.inserted_at, now(), now()
    FROM planting_projects p
    WHERE p.historical AND p.owner_id IS NOT NULL
    ON CONFLICT (project_id, user_id) DO NOTHING
    """
  end

  def down do
    # The owner rows stay: they are correct data either way.
    alter table(:planting_projects) do
      remove :historical
    end
  end
end
