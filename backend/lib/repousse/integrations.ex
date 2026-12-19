defmodule Repousse.Integrations do
  alias Repousse.Integrations.Workers.HelloassoSyncWorker

  @doc "Reads HelloAsso now, for a member who has just paid and is waiting."
  def check_helloasso_now, do: Repousse.Integrations.Helloasso.sync_unless_recent()

  def schedule_helloasso_sync do
    %{} |> HelloassoSyncWorker.new() |> Oban.insert()
  end
end
