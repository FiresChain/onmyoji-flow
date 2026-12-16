import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref } from "vue";
import { useTeamBatchImport } from "@/components/composables/useTeamBatchImport";
import {
  decodeTeamCodeFromQrImage,
  fetchTeamCodeImportSource,
} from "@/utils/teamCodeService";

vi.mock("@/utils/teamCodeService", () => ({
  decodeTeamCodeFromQrImage: vi.fn(),
  fetchTeamCodeImportSource: vi.fn(),
  createTeamCodeBatchDecoder: () => fetchTeamCodeImportSource,
}));

const qrFile = (name: string) => new File([], name, { type: "image/png" });
const sourceFor = (name: string) => ({ fileList: [{ name }] });

const scopes: ReturnType<typeof effectScope>[] = [];
const setup = () => {
  const scope = effectScope();
  scopes.push(scope);
  const active = ref(true);
  const formationValidation = ref(false);
  const decodingSingleQr = ref(false);
  const apply = vi.fn().mockResolvedValue(false);
  const batch = scope.run(() =>
    useTeamBatchImport({
      isActive: () => active.value,
      isImporting: () => false,
      isDecodingSingleQr: () => decodingSingleQr.value,
      formationValidation: () => formationValidation.value,
      apply,
    }),
  )!;
  return { active, formationValidation, decodingSingleQr, apply, batch };
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(decodeTeamCodeFromQrImage).mockImplementation((file) =>
    file.name === "bad.png"
      ? Promise.reject(new Error("No QR"))
      : Promise.resolve(`code for ${file.name}`),
  );
  vi.mocked(fetchTeamCodeImportSource).mockImplementation(async (code) =>
    sourceFor(code),
  );
});

afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop());
});

describe("batch team-code QR preview", () => {
  it("hands a single image back and waits for confirmation of a reordered, edited batch", async () => {
    const { batch, apply } = setup();
    const first = qrFile("first.png");
    const second = qrFile("second.png");
    expect(batch.selectFiles([first])).toBe(false);
    expect(batch.selectFiles([first, second])).toBe(true);
    expect(batch.pending.value).toBe(true);
    await flushPromises();
    const [firstRow, secondRow] = batch.rows.value;
    batch.updateTitle(firstRow.id, "My first guide");
    batch.move(secondRow.id, -1);
    expect(apply).not.toHaveBeenCalled();

    await batch.confirm();
    expect(apply).toHaveBeenCalledWith([
      { code: "code for second.png", source: secondRow.preview!.source },
      {
        code: "code for first.png",
        source: firstRow.preview!.source,
        title: "My first guide",
      },
    ]);
    expect(firstRow.preview!.source).toEqual(sourceFor("code for first.png"));
    expect(batch.rows.value).toHaveLength(2);
    apply.mockResolvedValue(true);
    await batch.confirm();
    expect(batch.rows.value).toHaveLength(0);
  });

  it("requires explicit skip, and replacing a failure keeps prior edits", async () => {
    const { batch, apply } = setup();
    batch.selectFiles([qrFile("first.png"), qrFile("bad.png")]);
    await flushPromises();
    const [first, failed] = batch.rows.value;
    expect(failed.error).toBe("No QR");
    expect(batch.failedCount.value).toBe(1);
    batch.updateTitle(first.id, "Keep this title");
    await batch.confirm();
    expect(apply).not.toHaveBeenCalled();
    batch.skipFailures.value = true;
    await batch.confirm();
    expect(apply).toHaveBeenLastCalledWith([
      expect.objectContaining({ title: "Keep this title" }),
    ]);
    batch.retry(failed.id, qrFile("replacement.png"));
    expect(batch.skipFailures.value).toBe(false);
    await flushPromises();
    expect(batch.readyCount.value).toBe(2);
    expect(batch.rows.value.map((row) => row.filename)).toEqual([
      "first.png",
      "replacement.png",
    ]);
    expect(first.title).toBe("Keep this title");
  });

  it("deduplicates service requests per mode and protects edited titles when validation changes", async () => {
    const { batch, formationValidation } = setup();
    vi.mocked(decodeTeamCodeFromQrImage).mockResolvedValue("same code");
    batch.selectFiles([qrFile("a.png"), qrFile("b.png")]);
    await flushPromises();
    batch.updateTitle(batch.rows.value[1].id, "Keep this title");
    expect(fetchTeamCodeImportSource).toHaveBeenCalledTimes(1);

    formationValidation.value = true;
    expect(batch.canConfirm.value).toBe(false);
    await flushPromises();
    expect(fetchTeamCodeImportSource).toHaveBeenLastCalledWith(
      "same code",
      expect.objectContaining({
        formationValidation: true,
      }),
    );
    formationValidation.value = false;
    await flushPromises();
    expect(fetchTeamCodeImportSource).toHaveBeenCalledTimes(2);
    expect(decodeTeamCodeFromQrImage).toHaveBeenCalledTimes(2);
    expect(batch.rows.value[1].title).toBe("Keep this title");
  });

  it("accepts individual dojo inputs and preserves the selected role across retry, regrouping and reorder", async () => {
    const { batch, apply } = setup();
    expect(batch.selectFiles([qrFile("bad.png")], "config")).toBe(true);
    batch.addCode("#TA#abc", "battle");
    await flushPromises();
    expect(batch.configCount.value).toBe(1);
    expect(batch.battleCount.value).toBe(1);
    expect(batch.canConfirm.value).toBe(false);
    const [a, b] = batch.rows.value;
    batch.retry(a.id, qrFile("new.png"));
    await flushPromises();
    batch.move(b.id, -1);
    expect(batch.rows.value.map((r) => r.role)).toEqual(["battle", "config"]);
    batch.setRole(a.id, "battle");
    expect(batch.battleCount.value).toBe(2);
    expect(batch.canConfirm.value).toBe(true);
    expect(fetchTeamCodeImportSource).toHaveBeenCalledTimes(2);
    expect(apply).not.toHaveBeenCalled();
  });

  it("appends another selection without rereading the batch and cancels queued work on close", async () => {
    const { batch, active } = setup();
    batch.selectFiles([qrFile("a.png"), qrFile("b.png")]);
    await flushPromises();
    batch.updateTitle(batch.rows.value[0].id, "Renamed");
    expect(batch.selectFiles([qrFile("c.png")])).toBe(true);
    await flushPromises();
    expect(batch.rows.value.map((r) => r.filename)).toEqual([
      "a.png",
      "b.png",
      "c.png",
    ]);
    expect(batch.rows.value[0].title).toBe("Renamed");
    expect(fetchTeamCodeImportSource).toHaveBeenCalledTimes(3);
    const signal = vi.mocked(fetchTeamCodeImportSource).mock.calls[2][1]
      ?.signal;
    expect(signal?.aborted).toBe(false);
    active.value = false;
    expect(signal?.aborted).toBe(true);
  });

  it("drops stale decodes after closing and guards against overlapping with single QR scanning", async () => {
    const { batch, active, decodingSingleQr } = setup();
    const files = [qrFile("a.png"), qrFile("b.png")];
    decodingSingleQr.value = true;
    expect(batch.selectFiles(files)).toBe(true);
    expect(batch.rows.value).toHaveLength(0);
    decodingSingleQr.value = false;
    let finishOldDecode!: (code: string) => void;
    vi.mocked(decodeTeamCodeFromQrImage).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOldDecode = resolve;
        }),
    );
    batch.selectFiles(files);
    active.value = false;
    active.value = true;
    batch.selectFiles([qrFile("new-a.png"), qrFile("new-b.png")]);
    finishOldDecode("stale code");
    await flushPromises();
    expect(batch.rows.value.map((row) => row.filename)).toEqual([
      "new-a.png",
      "new-b.png",
    ]);
    expect(fetchTeamCodeImportSource).toHaveBeenCalledTimes(2);
    expect(fetchTeamCodeImportSource).not.toHaveBeenCalledWith(
      "stale code",
      undefined,
    );
  });
});
