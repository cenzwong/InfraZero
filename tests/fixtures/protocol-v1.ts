import type { ProtocolEnvelope } from "../../src/protocol.js";

export const protocolV1GoldenRequest: ProtocolEnvelope = {
  version: 1,
  type: "request",
  id: "r1",
  method: "profile.get",
  payload: {
    active: true,
    blob: Uint8Array.from([1, 2, 3]),
    name: "Ada",
  },
};

export const protocolV1GoldenRequestJson =
  '{"version":1,"type":"request","id":"r1","method":"profile.get","payload":{"$iz":"object","entries":[["active",true],["blob",{"$iz":"bytes","data":"AQID"}],["name","Ada"]]}}';
