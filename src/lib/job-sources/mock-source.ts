import { MOCK_JOB_LISTINGS } from "@/lib/data/mock-jobs";
import type { JobSourceAdapter, JobSearchContext, JobSourceStatus } from "./types";

export const mockSource: JobSourceAdapter = {
  id: "mock",
  name: "Mock Data",
  boards: ["Demo listings"],

  isConfigured() {
    return process.env.JOB_SEARCH_USE_MOCK !== "false";
  },

  getStatus(): JobSourceStatus {
    const enabled = this.isConfigured();
    return {
      id: "mock",
      name: "Mock Data",
      description: "Sample jobs for development and testing",
      boards: ["Demo"],
      enabled,
      configured: true,
      requiresKey: "None",
      note: enabled
        ? "Active as fallback when no API keys are set"
        : "Disabled via JOB_SEARCH_USE_MOCK=false",
    };
  },

  async search(_ctx: JobSearchContext) {
    return {
      sourceId: "mock",
      listings: MOCK_JOB_LISTINGS.map((j) => ({ ...j })),
    };
  },
};
