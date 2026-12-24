import KbService from "./service"
import { Module } from "@medusajs/framework/utils"

export const KB_MODULE = "kb"

export default Module(KB_MODULE, {
  service: KbService,
})
