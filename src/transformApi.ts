/**
 * Client-side wrapper for file transformation API.
 * Provides easy methods to transform spreadsheets into program and log files.
 */

import { api } from "./api";
import type {
  TransformRequest,
  TransformResponse,
  TransformRefinedRequest,
  TransformAnswers,
  FileStructure,
} from "./lib/transformFile";
import { detectStructure } from "./lib/transformFile";

export class TransformClient {
  /**
   * Detect the structure of a spreadsheet file (first pass).
   * Does not require authentication.
   */
  static async detectStructure(content: string): Promise<FileStructure> {
    return Promise.resolve(detectStructure(content));
  }

  /**
   * Submit a file for transformation.
   * Returns questions that need answering, or the transformed files directly.
   */
  static async transform(request: TransformRequest): Promise<TransformResponse> {
    return api<TransformResponse>("/transform", request);
  }

  /**
   * Submit answers to transformation questions and get the final files.
   */
  static async refine(
    fileName: string,
    answers: TransformAnswers
  ): Promise<TransformResponse> {
    return api<TransformResponse>("/transform/confirm", {
      fileName,
      answers,
    });
  }

  /**
   * Convenience method: detect + transform in one call.
   * Useful when you want to handle questions immediately.
   */
  static async transformWithDetection(
    fileName: string,
    content: string,
    options?: Partial<TransformRequest>
  ): Promise<TransformResponse> {
    const structure = await this.detectStructure(content);
    return this.transform({
      fileName,
      content,
      hasResults: structure.hasResultsData,
      hasPlannedData: structure.hasPlannedData,
      weeks: structure.estimatedWeeks,
      sessionsPerWeek: structure.estimatedSessions / Math.max(1, structure.estimatedWeeks),
      ...options,
    });
  }

  /**
   * Parse a file upload and return its content.
   */
  static async readFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  }

  /**
   * Transform a File object directly.
   */
  static async transformFile(
    file: File,
    options?: Partial<TransformRequest>
  ): Promise<TransformResponse> {
    const content = await this.readFile(file);
    return this.transformWithDetection(file.name, content, options);
  }

  /**
   * Save program and log files locally as JSON.
   */
  static downloadFiles(
    program: any,
    log: any,
    blockName: string
  ): void {
    if (program) {
      const programJson = JSON.stringify(program, null, 2);
      const programBlob = new Blob([programJson], { type: "application/json" });
      const programUrl = URL.createObjectURL(programBlob);
      const programLink = document.createElement("a");
      programLink.href = programUrl;
      programLink.download = `${blockName}-program.json`;
      programLink.click();
      URL.revokeObjectURL(programUrl);
    }

    if (log) {
      const logJson = JSON.stringify(log, null, 2);
      const logBlob = new Blob([logJson], { type: "application/json" });
      const logUrl = URL.createObjectURL(logBlob);
      const logLink = document.createElement("a");
      logLink.href = logUrl;
      logLink.download = `${blockName}-log.json`;
      logLink.click();
      URL.revokeObjectURL(logUrl);
    }
  }

  /**
   * Import program, sessions, and/or body log entries directly into an athlete's account.
   * Coach-only. All parameters optional — provide at least one.
   * If clientId is provided, imports to that client; otherwise imports to the authenticated user.
   */
  static async importData(
    program?: Record<string, unknown>,
    sessions?: Array<{ id: string; [key: string]: unknown }>,
    bodyLog?: Array<{ id: string; [key: string]: unknown }>,
    clientId?: string
  ): Promise<{ ok: boolean; imported: number; summary: { program: number; sessions: number; bodyEntries: number } }> {
    return api<any>("/import", { program, sessions, bodyLog: bodyLog, clientId });
  }
}

export default TransformClient;
