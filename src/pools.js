// AnomaPay on BNB Chain. The older pool was moved into the current one on 19 November 2026.
export const TOPIC = {
  in: '0xa2012c479fe0240c5077c8e739841de4d4c0e6e809f651087ecf37cfc49f1265', // Wrapped(address indexed token, address indexed from, uint128 amount)
  out: '0x913c7ddda7bb2ef1a6490bd8ca12ced1ae8d832e1f6ed559b4766af855a5ea26', // Unwrapped(address indexed token, address indexed to, uint128 amount)
};
export const NOTES_CALL = '0xc44956d1'; // commitmentCount()
export const POOLS = [
  { name: 'older', adapter: '0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68', forwarder: '0xDe6A308ed57AF26BFf059e6C550BD4908aC1840e', from: 82_500_000, to: 134_700_000 },
  { name: 'current', adapter: '0x96F77C57a9fD3C3bD9fa249dEd3D81335BFD053b', forwarder: '0x4902fDf89CaA9F5957892367FE6ef2fa65Daa607', from: 134_566_344 },
];
