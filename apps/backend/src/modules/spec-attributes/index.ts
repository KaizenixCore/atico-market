import SpecAttributeService from "./service"
import { Module } from "@medusajs/framework/utils"

export const SPEC_ATTRIBUTES_MODULE = "specAttributes"

export default Module(SPEC_ATTRIBUTES_MODULE, {
  service: SpecAttributeService,
})