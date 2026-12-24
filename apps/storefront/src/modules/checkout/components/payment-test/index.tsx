import { Badge } from "@modules/common/components/ui"

const PaymentTest = ({ className }: { className?: string }) => {
  return (
    <Badge color="orange" className={className}>
      <span className="font-semibold">توجه:</span> صرفاً جهت تست
    </Badge>
  )
}

export default PaymentTest
