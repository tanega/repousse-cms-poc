defmodule Repousse.Impact.TreeReportTest do
  use ExUnit.Case, async: true

  alias Repousse.Impact.TreeReport

  defp changeset(attrs) do
    ids = %{"project_id" => Ecto.UUID.generate(), "author_id" => Ecto.UUID.generate()}
    TreeReport.changeset(%TreeReport{}, Map.merge(ids, attrs))
  end

  test "a report may give the share of trees that took, without a status" do
    assert changeset(%{"survival_rate" => 75}).valid?
    assert changeset(%{"survival_rate" => 0}).valid?
  end

  test "older reports with a status alone stay valid" do
    assert changeset(%{"status" => "thriving"}).valid?
  end

  test "a report says something, and the rate is a percentage" do
    refute changeset(%{}).valid?
    refute changeset(%{"survival_rate" => 130}).valid?
  end
end
