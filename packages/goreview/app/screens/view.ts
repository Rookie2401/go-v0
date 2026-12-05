/** What the shell hands a screen besides its element: whether this render is still the current one, and cleanup. */
export interface View {
  /** False once the learner has moved to another screen (or the app was destroyed): stop touching the DOM. */
  alive(): boolean;
  /** Register cleanup to run when the learner leaves this screen. */
  onDispose(fn: () => void): void;
  /**
   * For a screen that is one place with several addresses (the Great Library: the timeline, an entry, its shelf, a work). Once it has
   * registered here, a change of the address that stays within the screen is handed to `fn` (the parts after the screen's own name)
   * instead of the screen being drawn anew: nothing is reloaded, and the screen moves between its states itself.
   */
  onParams?(fn: (params: string[]) => void): void;
}
