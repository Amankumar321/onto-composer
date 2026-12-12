// The app's single render worker client.
import { assetSource } from "../storage/assets";
import { RenderClient } from "./client";

let client: RenderClient | undefined;
export const renderClient = () => (client ??= new RenderClient(assetSource));
