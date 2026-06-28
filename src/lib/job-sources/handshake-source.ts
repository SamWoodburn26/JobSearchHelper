import type { JobSourceAdapter, JobSearchContext, JobSourceStatus } from "./types";

/**
 * Handshake does not offer a public consumer job search API.
 * Access requires a university/employer partnership.
 *
 * TODO: Implement when you have Handshake API credentials:
 *   - Handshake EDU API (university partners only)
 *   - OAuth flow for student accounts
 *   - See: https://support.joinhandshake.com/hc/en-us/articles/360008215173
 */
export const handshakeSource: JobSourceAdapter = {
  id: "handshake",
  name: "Handshake",
  boards: ["Handshake"],

  isConfigured() {
    return !!(
      process.env.HANDSHAKE_API_KEY && process.env.HANDSHAKE_API_SECRET
    );
  },

  getStatus(): JobSourceStatus {
    return {
      id: "handshake",
      name: "Handshake",
      description: "Student and new-grad jobs (university partnership required)",
      boards: ["Handshake"],
      enabled: false,
      configured: this.isConfigured(),
      requiresKey: "HANDSHAKE_API_KEY + HANDSHAKE_API_SECRET",
      signupUrl: "https://joinhandshake.com/employers/",
      note: "No public API — requires university or employer partnership. Stub ready for when credentials are available.",
    };
  },

  async search(_ctx: JobSearchContext) {
    if (!this.isConfigured()) {
      return {
        sourceId: "handshake",
        listings: [],
        error: "Handshake API not available without university partnership",
      };
    }

    // TODO: Implement Handshake API integration
    return {
      sourceId: "handshake",
      listings: [],
      error: "Handshake integration not yet implemented",
    };
  },
};
