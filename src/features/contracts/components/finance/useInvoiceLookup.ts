import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { isInvoiceCode } from './invoiceCode';

export function useInvoiceLookup() {
  const [, setParams] = useSearchParams();
  const [search, setSearch] = useState('');

  // The transaction ledger excludes unpaid invoices. Search all accessible orders instead.
  function openInvoice(value: string) {
    if (!isInvoiceCode(value)) return false;
    setSearch(value.trim().toUpperCase());
    setParams({ tab: 'orders' });
    return true;
  }

  return { openInvoice, orderSearch: { search, setSearch } };
}
