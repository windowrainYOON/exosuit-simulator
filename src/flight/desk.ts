// Mouse and keys (PC): what they ask of the flight. Not two hands on two sticks but a view and a few directions; pad and touch never set it (`suit.desk` null).
/** vs: m/s up or down wanted in hover (null: hold the height); yaw, pitch: where the view points (rad, yaw as `heading`): in cruise the suit flies there;
 *  climb: straight up (cruise). */
export interface Desk { vs: number | null; yaw: number; pitch: number; climb: boolean }
