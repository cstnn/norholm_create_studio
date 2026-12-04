export type StudioCommand =
  | { action: 'export3mf' | 'exportConfig' }
  | { action: 'importConfig'; file: File };

export const STUDIO_COMMAND_EVENT = 'norholm:studio-command';

export function dispatchStudioCommand(command: StudioCommand) {
  window.dispatchEvent(new CustomEvent<StudioCommand>(STUDIO_COMMAND_EVENT, { detail: command }));
}
