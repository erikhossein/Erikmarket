export function addressToForm(item = {}) {
  return {
    title: item.title || "",
    recipient: item.recipient || "",
    phone: item.phone || "",
    province: item.province || "",
    city: item.city || "",
    postalCode: item.postalCode || "",
    address: item.addressLine || "",
    isDefault: Boolean(item.isDefault),
  };
}

export function toAddressPayload(form = {}) {
  const { address, ...fields } = form;
  return { ...fields, addressLine: address || "" };
}
