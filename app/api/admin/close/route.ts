import { controlDoor } from "../_door";

export function PATCH(request: Request) {
  return controlDoor(request, "close");
}
