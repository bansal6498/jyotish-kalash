// The package ships no types. Only what src/features/payments/razorpay.ts uses.
declare module 'react-native-razorpay' {
  const RazorpayCheckout: {
    open: (options: Record<string, unknown>) => Promise<unknown>;
  };
  export default RazorpayCheckout;
}
