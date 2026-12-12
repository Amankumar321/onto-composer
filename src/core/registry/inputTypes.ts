// Input-type registry (React-free): how each input type validates a value.
// UI parts (node body, placeholder editor) and CSV parsing plug in later per type.
import { isAssetValue, type InputType, type Value } from "../schema/common";

export interface InputTypeDef {
  type: InputType;
  /** Does this value belong to this input type? */
  accepts(value: Value): boolean;
  /** Is this value "empty" (counts as missing)? */
  isEmpty(value: Value): boolean;
}

export const inputTypes: Record<InputType, InputTypeDef> = {
  text: {
    type: "text",
    accepts: (v) => typeof v === "string",
    isEmpty: (v) => typeof v === "string" && v.trim() === "",
  },
  image: {
    type: "image",
    accepts: (v) => isAssetValue(v),
    isEmpty: () => false,
  },
};
