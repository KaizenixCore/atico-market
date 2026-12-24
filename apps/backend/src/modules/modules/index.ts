import ModuleService from "./service"
import { Module } from "@medusajs/framework/utils"

export const MODULES_MODULE = "modules"

export default Module(MODULES_MODULE, {
  service: ModuleService,
})