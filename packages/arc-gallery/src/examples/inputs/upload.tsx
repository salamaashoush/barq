import { For, Show, createSignal } from "@barqjs/core";
import {
  Bytes,
  FileDropZone,
  type FileRejection,
  FileUpload,
  Grid,
  Stack,
  Text,
  UploadQueue,
  useUploadQueue,
} from "@barqjs/arc";

import { type Uploaded, uploadFile } from "../../data/upload.ts";

export default function Uploads() {
  const [stored, setStored] = createSignal<readonly Uploaded[]>([]);
  const [rejected, setRejected] = createSignal<readonly FileRejection[]>([]);
  const queue = useUploadQueue({
    upload: uploadFile,
    concurrency: 1,
    onUploaded: (item) => setStored([...stored(), item.result as Uploaded]),
  });

  return (
    <Grid columns={{ base: 1, cqLg: 2 }} gap={8}>
      <Stack gap={3}>
        <Text weight="medium">FileUpload: images and PDFs up to 5 MB</Text>
        <FileUpload
          accept={["image/*", ".pdf"]}
          maxSize={5_000_000}
          maxFiles={4}
          upload={uploadFile}
        />
      </Stack>

      <Stack gap={3}>
        <Text weight="medium">A drop zone and a queue of your own</Text>
        <FileDropZone
          title="Drop a CSV of customers"
          accept={[".csv", "text/csv"]}
          maxSize={20_000_000}
          multiple={false}
          onFiles={(files) => queue.add(files)}
          onReject={setRejected}
        />
        <UploadQueue queue={queue} />
        <Show when={rejected().length > 0}>
          <Text size="xs" color="muted">
            {`${String(rejected().length)} file refused.`}
          </Text>
        </Show>
        <Show when={stored().length > 0}>
          <Stack gap={1}>
            <For each={stored()}>
              {(file) => (
                <Text size="xs" mono>
                  {file.id.slice(0, 8)} {file.name} <Bytes value={file.size} />
                </Text>
              )}
            </For>
          </Stack>
        </Show>
      </Stack>

      <Stack gap={3}>
        <Text weight="medium">Paused</Text>
        <FileDropZone
          onFiles={() => undefined}
          isDisabled
          title="Uploads are paused"
          hint="The workspace is read-only."
        />
      </Stack>
    </Grid>
  );
}
