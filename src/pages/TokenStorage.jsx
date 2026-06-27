import React, { useState } from 'react';
import {
  Plus,
  Search,
  CreditCard,
  Trash2, 
  RefreshCcw, 
  Edit, 
  X, 
  Ban, 
  CheckCircle
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import CardDetailsPanel from '../components/CardDetailsPanel';
import { calculateBonusFromSettings, hasValid12DigitReference, normalizeReferenceDigits } from '../utils/cardPricing';

const TokenStorage = () => {
  // useApp hook provides global context with current inventory/users/transactions.
  const {
    inventory,
    users,
    transactions,
    updateCard,
    addCard,
    deleteCard,
    addUser,
    settings,
    addLog,
    addTransaction,
    createManagedCard,
    rechargeManagedCard,
    refundManagedCard,
    removeManagedCard,
    replaceManagedCard,
    isBackendCard
  } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  
  // Modal States
  const [modalType, setModalType] = useState(null); // 'add', 'refund', 'create', 'replace', 'staff', 'staff-add'
  const [selectedCard, setSelectedCard] = useState(null);
  const [amount, setAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [newCardId, setNewCardId] = useState('');
  const [newCardName, setNewCardName] = useState('');
  const [newCardPhone, setNewCardPhone] = useState('');
  const [newCardBalance, setNewCardBalance] = useState('');
  const [newCardMembership, setNewCardMembership] = useState('MEMBER');
  const [replacementCardId, setReplacementCardId] = useState('');
  const [error, setError] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [undoState, setUndoState] = useState(null);
  const [selectedCards, setSelectedCards] = useState([]);
  const [addPaymentMethod, setAddPaymentMethod] = useState('CASH');
  const [createPaymentMethod, setCreatePaymentMethod] = useState('CASH');
  const [refundMethod, setRefundMethod] = useState('CASH');
  const [cardTxnId, setCardTxnId] = useState('');
  const [addCardTxnId, setAddCardTxnId] = useState('');
  const [newCardArcadeId, setNewCardArcadeId] = useState('');
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [refModalMode, setRefModalMode] = useState(null);
  const [refInput, setRefInput] = useState('');
  const [refError, setRefError] = useState('');
  const [activeCardId, setActiveCardId] = useState(null);
  const { user } = useApp();
  const defaultArcadeId = user?.arcadeId || '';

  const handleIssueStaffCard = async () => {
    const normalizedCardId = newCardId.trim().toUpperCase();
    const normalizedName = newCardName.trim();
    const normalizedPhone = newCardPhone.trim();

    if (!normalizedCardId || !normalizedName || !normalizedPhone) {
      setError('Card ID, Staff Name, and Phone Number are required');
      return;
    }
    if (normalizedCardId.length !== 8) {
      setError('Card ID must be exactly 8 characters');
      return;
    }
    if (inventory.some(c => c.id === normalizedCardId)) {
      setError('This Card ID already exists');
      return;
    }
    if (!/^\d{10}$/.test(normalizedPhone)) {
      setError('Phone number must be exactly 10 digits');
      return;
    }

    try {
      await createManagedCard({
        cardId: normalizedCardId,
        ownerName: normalizedName,
        contactNo: normalizedPhone,
        membership: 'STAFF',
        paymentType: 'SYSTEM',
        balance: Number(newCardBalance || 0),
        staff: true,
        arcadeId: newCardArcadeId.trim()
      });
    } catch (apiError) {
      setError(apiError.message || 'Unable to issue staff card');
      return;
    }

    addLog(
      'SUCCESS',
      `Staff card issued: ${normalizedCardId} to ${normalizedName}.`,
      'Inventory'
    );

    closeModal();
  };

  const getCardDisplayName = (card) => {
    const linkedUser = users.find((user) => user.id === card.userId || user.cardId === card.id);
    return linkedUser?.name || card.issuedTo || 'Guest';
  };

  // Undo Timer
  React.useEffect(() => {
    let timer;
    if (undoState) {
      timer = setTimeout(() => setUndoState(null), 20000);
    }
    return () => clearTimeout(timer);
  }, [undoState]);

  // Keyboard Shortcuts (Only Esc needed locally)
  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && modalType) {
        closeModal();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalType]);

  const filteredInventory = inventory.filter(card => 
    card.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    getCardDisplayName(card).toLowerCase().includes(searchTerm.toLowerCase())
  );

  const openModal = (type, card = null) => {
    setModalType(type);
    setSelectedCard(card);
    setAmount('');
    setRefundReason('');
    setNewCardId('');
    setNewCardName('');
    setNewCardPhone('');
    setNewCardBalance('');
    setNewCardMembership('MEMBER');
    setNewCardArcadeId(defaultArcadeId);
    setReplacementCardId('');
    setError('');
    setPreviewMode(false);
    if (type === 'add' || type === 'bulk-add') {
      setAddPaymentMethod('CASH');
      setAddCardTxnId('');
    }
    if (type === 'create') {
      setCreatePaymentMethod('CASH');
      setCardTxnId('');
    }
    if (type === 'refund') {
      setRefundMethod('CASH');
    }
  };

  const closeModal = () => {
    setModalType(null);
    setSelectedCard(null);
    setAmount('');
    setRefundReason('');
    setNewCardId('');
    setNewCardName('');
    setNewCardPhone('');
    setNewCardBalance('');
    setNewCardMembership('MEMBER');
    setNewCardArcadeId(defaultArcadeId);
    setReplacementCardId('');
    setError('');
    setPreviewMode(false);
    setAddPaymentMethod('CASH');
    setCreatePaymentMethod('CASH');
    setRefundMethod('CASH');
    setCardTxnId('');
    setAddCardTxnId('');
  };

  const toggleSelectAll = () => {
    const currentList = filteredInventory;
    if (selectedCards.length === currentList.length) {
      setSelectedCards([]);
    } else {
      setSelectedCards(currentList.map(c => c.id));
    }
  };

  const toggleSelectCard = (id) => {
    if (selectedCards.includes(id)) {
      setSelectedCards(selectedCards.filter(c => c !== id));
    } else {
      setSelectedCards([...selectedCards, id]);
    }
  };

  const handleUndo = () => {
    if (!undoState) return;
    const { type, data } = undoState;
    if (type === 'DELETE') addCard(data);
    else if (type === 'REFUND' || type === 'STATUS_CHANGE') updateCard(data);
    setUndoState(null);
  };

  const handleAddStaffTokens = () => {
    if (!selectedCard) return;
    if (!amount || isNaN(amount) || Number(amount) <= 0) {
      setError('Please enter a valid positive token amount');
      return;
    }

    const tokensToAdd = parseInt(amount, 10);
    const staffCard = selectedCard;
    const newBalance = staffCard.balance + tokensToAdd;
    
    updateCard({ ...staffCard, balance: newBalance });
    
    addLog('INFO', `Staff Recharge: Card ${staffCard.id} | Added: +${tokensToAdd} | New Balance: ${newBalance}`, 'Inventory');
    
    addTransaction({
      id: `TX-${Date.now()}`,
      time: new Date().toLocaleTimeString(),
      cardId: staffCard.id,
      type: 'CREDIT',
      amount: tokensToAdd,
      terminal: 'Employee Staff Recharge',
      status: 'SUCCESS',
      paymentMethod: 'SYSTEM',
      paymentRef: null
    });

    closeModal();
  };

  const handleAddTokens = async (paymentRef) => {
    if (!amount || isNaN(amount) || Number(amount) <= 0) {
      setError('Please enter a valid positive amount');
      return;
    }
    const digits = normalizeReferenceDigits(paymentRef || addCardTxnId);
    if (addPaymentMethod !== 'CASH' && !hasValid12DigitReference(digits)) {
      setError(addPaymentMethod === 'CARD' ? 'Card transaction ID must be 12 digits' : 'UPI reference must be 12 digits');
      return;
    }
    const { amount: paidAmount, bonus, finalBalance } = calculateBonusFromSettings(amount, settings);

    if (!previewMode) {
      setPreviewMode(true);
      return;
    }

    if (modalType === 'bulk-add') {
      const val = finalBalance;
      selectedCards.forEach(id => {
        const card = inventory.find(c => c.id === id);
        if (card) {
          updateCard({ ...card, balance: card.balance + val });
          addTransaction({
            id: `TX-${Date.now()}-${id}`,
            time: new Date().toLocaleTimeString(),
            cardId: id,
            type: 'CREDIT',
            amount: val,
            terminal: 'Employee Bulk Recharge',
            status: 'SUCCESS',
            paymentMethod: addPaymentMethod,
            paymentRef: addPaymentMethod === 'CASH' ? null : digits
          });
        }
      });
      addLog('INFO', `Bulk recharge: Paid ${paidAmount} | Bonus ${bonus} | Final +${val} tokens for ${selectedCards.length} cards`, 'Inventory');
      setSelectedCards([]); 
      closeModal();
      return;
    }

    try {
      if (isBackendCard(selectedCard)) {
        await rechargeManagedCard({
          cardId: selectedCard.id,
          amount: paidAmount,
          token_balance: finalBalance
        });
      }

      const newBalance = (selectedCard.balance || 0) + paidAmount;
      const newTokenBalance = (selectedCard.token_balance || selectedCard.balance || 0) + finalBalance;
      updateCard({ 
        ...selectedCard, 
        balance: newBalance, 
        token_balance: newTokenBalance,
        backendSynced: isBackendCard(selectedCard) || selectedCard.backendSynced 
      });
      addLog('INFO', `Recharge: Card ${selectedCard.id} | Paid: ${paidAmount} | Bonus: ${bonus} | Added: +${finalBalance} | New Balance: ${newBalance}`, 'Inventory');
      addTransaction({
        id: `TX-${Date.now()}`,
        time: new Date().toLocaleTimeString(),
        cardId: selectedCard.id,
        type: 'CREDIT',
        amount: finalBalance,
        terminal: 'Employee Add Tokens',
        status: 'SUCCESS',
        paymentMethod: addPaymentMethod,
        paymentRef: addPaymentMethod === 'CASH' ? null : digits
      });
      closeModal();
    } catch (apiError) {
      setError(apiError.message || 'Unable to recharge this card');
    }
  };

  // Handle refund: deduct balance from selected card and log refund transaction.
  // Supports undo for quick recovery and promotes safe refund behavior.
  const handleRefund = async (paymentRef) => {
    if (!amount || isNaN(amount) || Number(amount) <= 0) {
      setError('Please enter a valid positive amount');
      return;
    }
    if (!refundReason.trim()) {
      setError('Please enter a refund reason');
      return;
    }
    const val = parseInt(amount);
    if (val > selectedCard.balance) {
      setError('Insufficient balance for refund');
      return;
    }
    
    if (!previewMode) {
      setPreviewMode(true);
      return;
    }

    setUndoState({ type: 'REFUND', data: { ...selectedCard } });
    const newBalance = Number(selectedCard.balance) - val;

    try {
      if (isBackendCard(selectedCard)) {
        await refundManagedCard({
          cardId: selectedCard.id,
          reason: refundReason.trim(),
          amount: val
        });
      }
      updateCard({ ...selectedCard, balance: newBalance });
    } catch (apiError) {
      setError(apiError.message || 'Unable to process refund');
      return;
    }

    addLog('WARNING', `Refund processed: Card ${selectedCard.id} | Amount: -${val}`, 'Inventory');
    addTransaction({
      id: `TX-${Date.now()}`,
      time: new Date().toLocaleTimeString(),
      cardId: selectedCard.id,
      type: 'DEBIT',
      amount: val,
      terminal: 'Employee Refund',
      status: 'SUCCESS',
      paymentMethod: refundMethod,
      paymentRef: paymentRef || null
    });
    closeModal();
  };

  // Register a new card (member or staff, depending on membership field).
  // This operation creates both user meta and inventory card.
  const handleCreateCard = async (paymentRef) => {
    const normalizedCardId = newCardId.trim().toUpperCase();
    const normalizedName = newCardName.trim();
    const normalizedPhone = newCardPhone.trim();

    if (!normalizedCardId) {
      setError('Card ID is required');
      return;
    }
    if (normalizedCardId.length !== 8) {
      setError('Card ID must be exactly 8 characters');
      return;
    }
    if (!normalizedName) {
      setError('Name is required');
      return;
    }
    if (!/^\d{10}$/.test(normalizedPhone)) {
      setError('Phone number must be exactly 10 digits');
      return;
    }
    if (inventory.some(c => c.id === normalizedCardId)) {
      setError('Card ID already exists');
      return;
    }
    
    const inputAmount = amount ? parseInt(amount) : 0;
    const digits = normalizeReferenceDigits(paymentRef || cardTxnId);
    if (inputAmount < (settings?.minIssueAmount || 0)) {
      setError(`Minimum issue amount is ₹${settings?.minIssueAmount || 0}`);
      return;
    }

    if (createPaymentMethod !== 'CASH' && !hasValid12DigitReference(digits)) {
      setError(createPaymentMethod === 'CARD' ? 'Card transaction ID must be 12 digits' : 'UPI reference must be 12 digits');
      return;
    }

    if (!previewMode) {
      setPreviewMode(true);
      return;
    }

    const { bonus, finalBalance } = calculateBonusFromSettings(inputAmount, settings);

    try {
      await createManagedCard({
        cardId: normalizedCardId,
        ownerName: normalizedName,
        contactNo: normalizedPhone,
        membership: newCardMembership || 'MEMBER',
        paymentType: createPaymentMethod,
        balance: inputAmount,
        token_balance: finalBalance
      });

      addLog('SUCCESS', `Card registered: ${normalizedCardId} | Paid: ${inputAmount} | Bonus: ${bonus} | Final: ${finalBalance}${createPaymentMethod === 'CASH' ? '' : ` | Ref: ${digits}`}`, 'Inventory');
      addTransaction({
        id: `TX-${Date.now()}`,
        time: new Date().toLocaleTimeString(),
        cardId: normalizedCardId,
        type: 'CREDIT',
        amount: finalBalance,
        terminal: 'Employee Register New Card',
        status: 'SUCCESS',
        paymentMethod: createPaymentMethod,
        paymentRef: createPaymentMethod === 'CASH' ? null : digits
      });
      closeModal();
    } catch (error) {
      setError(error.message || 'Unable to create card');
    }
  };

  const handleReplaceCard = async () => {
    const normalizedReplacementCardId = replacementCardId.trim().toUpperCase();

    if (!normalizedReplacementCardId) {
      setError('New Card ID is required');
      return;
    }
    if (inventory.some(c => c.id === normalizedReplacementCardId)) {
      setError('New Card ID already exists');
      return;
    }
    if (normalizedReplacementCardId === selectedCard.id) {
      setError('New Card ID cannot be same as old');
      return;
    }

    if (!previewMode) {
      setPreviewMode(true);
      return;
    }

    try {
      if (isBackendCard(selectedCard)) {
        await replaceManagedCard({
          oldCardId: selectedCard.id,
          newCardId: normalizedReplacementCardId,
          reason: 'Lost'
        });
      } else {
        // Option to delete the old card instead of just blocking it
        if (window.confirm(`Do you want to PERMANENTLY DELETE the old card (${selectedCard.id})? \n(Cancel will just block it)`)) {
          deleteCard(selectedCard.id);
        } else {
          updateCard({ ...selectedCard, status: 'BLOCKED', balance: 0 });
        }
        
        const newCard = {
          id: normalizedReplacementCardId,
          phone: selectedCard.phone,
          balance: selectedCard.balance,
          status: 'ACTIVE',
          lastUsed: 'Transferred from ' + selectedCard.id,
          issuedTo: selectedCard.issuedTo || 'Replacement Guest'
        };
        addCard(newCard);
      }
      addLog('WARNING', `Card replaced: ${selectedCard.id} -> ${normalizedReplacementCardId}`, 'Inventory');
      closeModal();
    } catch (error) {
      setError(error.message || 'Unable to replace card');
    }
  };

  const toggleStatus = (card) => {
    setUndoState({ type: 'STATUS_CHANGE', data: { ...card } });
    const newStatus = card.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
    updateCard({ ...card, status: newStatus });
  };

  const handleDelete = async (id) => {
    if (window.confirm(`Are you sure you want to delete card ${id}?`)) {
      const cardToDelete = inventory.find(c => c.id === id);
      if (cardToDelete) {
        try {
          if (isBackendCard(cardToDelete)) {
            await removeManagedCard(id);
          } else {
            deleteCard(id);
          }
          setUndoState({ type: 'DELETE', data: cardToDelete });
        } catch (error) {
          setError(error.message || 'Unable to delete this card');
          return;
        }
        if (activeCardId === id) setActiveCardId(null);
      }
    }
  };

  const handleBulkBlock = () => {
    if (confirm(`Toggle status for ${selectedCards.length} cards?`)) {
      selectedCards.forEach(id => {
        const card = inventory.find(c => c.id === id);
        if (card) {
           const newStatus = card.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
           updateCard({ ...card, status: newStatus });
        }
      });
      setSelectedCards([]);
    }
  };

  const handleBulkDelete = async () => {
    if (confirm(`Are you sure you want to delete ${selectedCards.length} cards?`)) {
      if (activeCardId && selectedCards.includes(activeCardId)) {
        setActiveCardId(null);
      }
      try {
        for (const id of selectedCards) {
          const cardToDelete = inventory.find(c => c.id === id);
          if (!cardToDelete) continue;
          if (isBackendCard(cardToDelete)) {
            await removeManagedCard(id);
          } else {
            deleteCard(id);
          }
        }
        setSelectedCards([]);
      } catch (error) {
        setError(error.message || 'Unable to delete one or more cards');
      }
    }
  };

  const totalCards = inventory.length;
  const activeCards = inventory.filter(c => c.status === 'ACTIVE').length;
  const blockedCards = inventory.filter(c => c.status === 'BLOCKED').length;
  const renderUidBox = (label, value) => (
    <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
      <input
        type="text"
        readOnly
        value={value ? String(value).toUpperCase().slice(0, 8) : 'Waiting for scan'}
        className="mt-2 w-full bg-white border border-gray-200 rounded-lg px-3 py-2 font-mono text-sm text-gray-800"
      />
    </div>
  );
  const StatCard = ({ title, value, color, icon: Icon }) => (
    <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between">
      <div>
        <p className="text-sm text-gray-500 font-medium">{title}</p>
        <p className="text-2xl font-bold text-gray-800 mt-1">{value}</p>
      </div>
      <div className={`p-3 rounded-lg ${color} text-white`}>
        <Icon size={20} />
      </div>
    </div>
  );

  return (
    <div className="space-y-6 relative">
      <div className="flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-800">Cards Info</h2>
          <p className="text-gray-500">Employee view for card management.</p>
        </div>
        <div className="flex space-x-3">
          <button 
            onClick={() => openModal('staff')}
            className="bg-purple-600 hover:bg-purple-700 text-white px-6 py-2 rounded-lg flex items-center space-x-2 transition-colors font-bold shadow-md"
          >
            <Plus size={20} />
            <span>Issue Staff Card</span>
          </button>
          <button 
            onClick={() => openModal('create')}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg flex items-center space-x-2 transition-colors font-bold shadow-md"
          >
            <Plus size={20} />
            <span>Register New Card</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-1 gap-4">
        <StatCard title="Total Cards" value={totalCards} color="bg-blue-500" icon={CreditCard} />
      </div>

      <div className="flex items-center justify-between gap-4">
        <div className="relative max-w-md w-full">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input 
            type="text" 
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            placeholder="Search by ID or Name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
  
      </div>

      {selectedCards.length > 0 && (
        <div className="bg-indigo-900 text-white p-4 rounded-xl shadow-lg flex items-center justify-between animate-in fade-in slide-in-from-top-4">
          <div className="flex items-center space-x-4">
            <span className="font-bold text-lg">{selectedCards.length} Selected</span>
            <button onClick={() => setSelectedCards([])} className="text-gray-300 hover:text-white text-sm underline">Clear</button>
          </div>
          <div className="flex space-x-3">
            <button 
              onClick={() => openModal('bulk-add')}
              className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg font-bold flex items-center space-x-2"
            >
              <Plus size={18} /> <span>Recharge All</span>
            </button>
            <button 
              onClick={handleBulkBlock}
              className="bg-yellow-600 hover:bg-yellow-700 px-4 py-2 rounded-lg font-bold flex items-center space-x-2"
            >
              <Ban size={18} /> <span>Toggle Status</span>
            </button>
            <button 
              onClick={handleBulkDelete}
              className="bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg font-bold flex items-center space-x-2"
            >
              <Trash2 size={18} /> <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      <div className="bg-black text-white rounded-xl p-6 shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left border-b border-gray-800">
                <th className="pb-4 pl-4 w-10">
                  <input 
                    type="checkbox" 
                    checked={selectedCards.length > 0 && selectedCards.length === filteredInventory.length}
                    onChange={toggleSelectAll}
                    className="w-5 h-5 rounded border-gray-600 bg-gray-800 text-indigo-600 cursor-pointer"
                  />
                </th>
                <th className="pb-4 font-bold text-xl">CARD ID</th>
                <th className="pb-4 font-bold text-xl">NAME</th>
                <th className="pb-4 font-bold text-xl">MEMBERSHIP</th>
                <th className="pb-4 font-bold text-xl">BALANCE (₹)</th>
                <th className="pb-4 font-bold text-xl text-purple-400">TOKEN BALANCE</th>
                <th className="pb-4 font-bold text-xl text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {filteredInventory.map((card) => {
                const isLowBalance = card.balance < 50;
                return (
                  <tr
                    key={card.id}
                    onClick={() => setActiveCardId(card.id)}
                    className={`group hover:bg-gray-900 transition-colors cursor-pointer ${isLowBalance ? 'bg-red-900/20' : ''} ${activeCardId === card.id ? 'bg-gray-900' : ''}`}
                  >
                    <td className="py-4 pl-4">
                      <input 
                        type="checkbox" 
                        checked={selectedCards.includes(card.id)}
                        onChange={() => toggleSelectCard(card.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-5 h-5 rounded border-gray-600 bg-gray-800 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-4 text-xl font-mono">
                      {card.id}
                      {isLowBalance && <span className="ml-2 px-2 py-0.5 bg-red-600 text-white text-sm rounded-full">Low</span>}
                    </td>
                    <td className="py-4 text-xl text-gray-200">{getCardDisplayName(card)}</td>
                    <td className="py-4">
                      <span className={`px-3 py-1 rounded-full text-sm font-bold ${
                        String(card.membership || '').toUpperCase() === 'STAFF'
                          ? 'bg-purple-900/70 text-purple-300'
                          : 'bg-gray-700 text-gray-300'
                      }`}>
                        {card.membership || 'MEMBER'}
                      </span>
                    </td>
                    <td className="py-4 text-xl font-bold">
                      ₹{card.balance}
                    </td>
                    <td className="py-4 text-xl font-bold text-purple-400">
                      {card.token_balance ?? card.balance} <span className="text-sm font-normal opacity-70">Tokens</span>
                    </td>
                    <td className="py-4">
                      <div className="flex items-center justify-end space-x-2">
                        <button type="button" onClick={(e) => { e.stopPropagation(); openModal('add', card); }} className="bg-blue-600 p-2 rounded-lg hover:bg-blue-700"><Plus size={18} /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); openModal('refund', card); }} className="bg-yellow-600 p-2 rounded-lg hover:bg-yellow-700"><RefreshCcw size={18} /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); openModal('replace', card); }} className="bg-purple-600 p-2 rounded-lg hover:bg-purple-700"><RefreshCcw size="18" className="rotate-90" /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); handleDelete(card.id); }} className="bg-red-600 p-2 rounded-lg hover:bg-red-700"><Trash2 size={18} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {activeCardId && (
        <CardDetailsPanel
          cardId={activeCardId}
          onClose={() => setActiveCardId(null)}
        />
      )}

      {/* --- Modals --- */}
      {modalType && (
        <div className={`fixed inset-0 bg-black/50 backdrop-blur-sm flex justify-center z-50 p-4 ${modalType === 'create' ? 'items-start overflow-y-auto py-8' : 'items-center'}`}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="text-xl font-bold text-gray-900">
                {modalType === 'staff' ? 'Issue Staff Card' : 
                 modalType === 'create' ? 'Register New Card' : 
                 modalType === 'add' ? 'Add Tokens' :
                 modalType === 'staff-add' ? 'Add Staff Tokens' :
                 modalType === 'bulk-add' ? 'Bulk Add Tokens' :
                 modalType === 'refund' ? 'Refund / Deduct' : 'Replace Card'}
              </h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600"><X size={24} /></button>
            </div>
            
            {!previewMode ? (
              <div className="p-8 space-y-4">
                {modalType === 'staff' && (
                  <>
                    {renderUidBox('Scanned Card UID', newCardId)}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Card ID (exactly 8 chars)</label>
                      <input 
                        type="text" 
                        maxLength={8}
                        value={newCardId} 
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
                          setNewCardId(val);
                        }} 
                        className="w-full p-3 border rounded-xl font-mono" 
                        placeholder="8-char ID (e.g. FB67HH99)" 
                        autoFocus 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Staff Name</label>
                      <input type="text" value={newCardName} onChange={(e) => setNewCardName(e.target.value)} className="w-full p-3 border rounded-xl" placeholder="Full name..." />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                      <input type="text" maxLength={10} value={newCardPhone} onChange={(e) => setNewCardPhone(e.target.value.replace(/\D/g, ''))} className="w-full p-3 border rounded-xl" placeholder="10-digit phone" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Free Card Taps (Balance)</label>
                      <input
                        type="number"
                        value={newCardBalance}
                        onChange={(e) => setNewCardBalance(e.target.value)}
                        className="w-full p-3 border rounded-xl"
                        placeholder="Number of free taps..."
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Arcade ID</label>
                      <input
                        type="text"
                        value={newCardArcadeId}
                        readOnly
                        disabled
                        className="w-full p-3 border rounded-xl bg-gray-100 text-gray-500 cursor-not-allowed"
                        placeholder="Arcade ID"
                      />
                    </div>
                        {error && <p className="text-red-500 text-sm">{error}</p>}
                    <button onClick={handleIssueStaffCard} className="w-full bg-purple-600 text-white py-3 rounded-xl font-bold">Issue Staff Card</button>
                  </>
                )}

                {modalType === 'staff-add' && selectedCard && (
                  <>
                    <div className="bg-blue-50 p-4 rounded-xl flex justify-between">
                      <span className="text-blue-700 font-medium">Staff Card:</span>
                      <span className="font-bold">{selectedCard.id}</span>
                    </div>
                    <div className="bg-gray-50 p-4 rounded-xl flex justify-between">
                      <span className="text-gray-600 font-medium">Current Balance:</span>
                      <span className="font-bold">{selectedCard.balance}</span>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Tokens to Add</label>
                      <input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full p-3 border rounded-xl text-lg" placeholder="0" autoFocus />
                    </div>
                    {error && <p className="text-red-500 text-sm">{error}</p>}
                    <button onClick={handleAddStaffTokens} className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold">Add Tokens</button>
                  </>
                )}

                {modalType === 'create' && (
                  <>
                    {renderUidBox('Scanned Card UID', newCardId)}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Card ID (exactly 8 chars)</label>
                      <input 
                        type="text" 
                        maxLength={8}
                        value={newCardId} 
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
                          setNewCardId(val);
                        }} 
                        className="w-full p-3 border rounded-xl font-mono" 
                        placeholder="e.g. FB67HH99" 
                        autoFocus 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                      <input type="text" value={newCardName} onChange={(e) => setNewCardName(e.target.value)} className="w-full p-3 border rounded-xl" placeholder="Guest name..." />
                    </div>
                    <div>                      <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                      <input type="text" maxLength={10} value={newCardPhone} onChange={(e) => setNewCardPhone(e.target.value.replace(/\D/g, ''))} className="w-full p-3 border rounded-xl" placeholder="10-digit phone" />
                    </div>
                    <div>                      <label className="block text-sm font-medium text-gray-700 mb-1">Initial Tokens (₹{settings?.minIssueAmount || 0} min)</label>
                      <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full p-3 border rounded-xl" placeholder="0" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Membership</label>
                      <select
                        value={newCardMembership}
                        onChange={(e) => setNewCardMembership(e.target.value)}
                        className="w-full p-3 border rounded-xl bg-white"
                      >
                        <option value="MEMBER">Member</option>
                        <option value="VIP">VIP</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Arcade ID</label>
                      <input
                        type="text"
                        value={newCardArcadeId}
                        readOnly
                        disabled
                        className="w-full p-3 border rounded-xl bg-gray-100 text-gray-500 cursor-not-allowed"
                        placeholder="Arcade ID"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method</label>
                      <div className="flex space-x-2">
                        {['CASH', 'UPI', 'CARD'].map(m => (
                          <button key={m} onClick={() => setCreatePaymentMethod(m)} className={`flex-1 py-2 rounded-lg border text-xs font-bold ${createPaymentMethod === m ? 'bg-indigo-600 text-white' : 'bg-white text-gray-600'}`}>{m}</button>
                        ))}
                      </div>
                    </div>
                    {createPaymentMethod !== 'CASH' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Issue Reference Number (12 digits)</label>
                        <input type="text" maxLength={12} value={cardTxnId} onChange={(e) => setCardTxnId(normalizeReferenceDigits(e.target.value))} className="w-full p-3 border rounded-xl font-mono" placeholder="123456789012" />
                      </div>
                    )}
                    {error && <p className="text-red-500 text-sm">{error}</p>}
                    <button onClick={() => handleCreateCard(null)} className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold">Review Registration</button>
                  </>
                )}

                {(modalType === 'add' || modalType === 'bulk-add') && (
                  <>
                    <div className="bg-blue-50 p-4 rounded-xl flex justify-between">
                      <span className="text-blue-700 font-medium">Adding to:</span>
                      <span className="font-bold">{modalType === 'bulk-add' ? `${selectedCards.length} Cards` : selectedCard.id}</span>
                    </div>
                    {modalType !== 'bulk-add' && renderUidBox('Card UID', selectedCard?.id)}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Amount</label>
                      <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full p-3 border rounded-xl text-lg" placeholder="0" autoFocus />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Payment</label>
                      <div className="flex space-x-2">
                        {['CASH', 'UPI', 'CARD'].map(m => (
                          <button key={m} onClick={() => setAddPaymentMethod(m)} className={`flex-1 py-2 rounded-lg border text-xs font-bold ${addPaymentMethod === m ? 'bg-blue-600 text-white' : 'bg-white text-gray-600'}`}>{m}</button>
                        ))}
                      </div>
                    </div>
                    {addPaymentMethod !== 'CASH' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          {addPaymentMethod === 'CARD' ? 'Card Transaction ID (12 digits)' : 'Payment Reference (12 digits)'}
                        </label>
                        <input
                          type="text"
                          maxLength={12}
                          value={addCardTxnId}
                          onChange={(e) => setAddCardTxnId(normalizeReferenceDigits(e.target.value))}
                          className="w-full p-3 border rounded-xl font-mono"
                          placeholder="123456789012"
                        />
                      </div>
                    )}
                    {error && <p className="text-red-500 text-sm">{error}</p>}
                    <button onClick={() => handleAddTokens(null)} className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold">Review Recharge</button>
                  </>
                )}

                {modalType === 'refund' && (
                  <>
                    <div className="bg-yellow-50 p-4 rounded-xl flex justify-between">
                      <span className="text-yellow-700 font-medium">Balance:</span>
                      <span className="font-bold">{selectedCard.balance}</span>
                    </div>
                    {renderUidBox('Card UID', selectedCard?.id)}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Refund Amount</label>
                      <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full p-3 border rounded-xl text-lg" placeholder="0" autoFocus />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Refund Reason</label>
                      <input type="text" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} className="w-full p-3 border rounded-xl" placeholder="Enter refund reason" />
                    </div>
                    {error && <p className="text-red-500 text-sm">{error}</p>}
                    <button onClick={() => handleRefund(null)} className="w-full bg-yellow-600 text-white py-3 rounded-xl font-bold">Review Refund</button>
                  </>
                )}

                {modalType === 'replace' && (
                  <>
                    <div className="bg-purple-50 p-4 rounded-xl text-sm space-y-1">
                      <p>Old Card: <strong>{selectedCard.id}</strong></p>
                      <p>Balance: <strong>{selectedCard.balance}</strong></p>
                    </div>
                    {renderUidBox('Old Card UID', selectedCard?.id)}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">New Card ID (exactly 8 chars)</label>
                      <input 
                        type="text" 
                        maxLength={8}
                        value={replacementCardId} 
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
                          setReplacementCardId(val);
                        }} 
                        className="w-full p-3 border rounded-xl font-mono" 
                        placeholder="8-char ID (e.g. FB67HH99)" 
                        autoFocus 
                      />
                    </div>
                    {renderUidBox('New Card UID', replacementCardId)}
                    {error && <p className="text-red-500 text-sm">{error}</p>}
                    <button onClick={handleReplaceCard} className="w-full bg-purple-600 text-white py-3 rounded-xl font-bold">Transfer & Replace</button>
                  </>
                )}
              </div>
            ) : (
              <div className="p-8 space-y-4">
                <div className="bg-gray-50 p-6 rounded-2xl border-2 border-dashed border-gray-200 space-y-4">
                  <h4 className="text-center font-bold text-gray-400 uppercase tracking-widest text-xs">Transaction Receipt</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm"><span>Action:</span><span className="font-bold">{modalType.toUpperCase()}</span></div>
                    {selectedCard && <div className="flex justify-between text-sm"><span>Card ID:</span><span className="font-mono">{selectedCard.id}</span></div>}
                    <div className="flex justify-between text-lg font-bold border-t pt-2 mt-2">
                      <span>{modalType === 'replace' ? 'Transferred:' : 'Total:'}</span>
                      <span className={modalType === 'refund' ? 'text-red-600' : 'text-green-600'}>
                        {modalType === 'replace'
                          ? `+${selectedCard?.balance ?? 0} Tokens`
                          : modalType === 'refund'
                            ? `-${amount || 0} Tokens`
                            : `+?${amount || 0}`}
                      </span>
                    </div>
                    {modalType === 'refund' && refundReason && (
                      <div className="flex justify-between text-sm italic text-gray-500 mt-1">
                        <span>Reason:</span>
                        <span>{refundReason}</span>
                      </div>
                    )}
                  </div>
                </div>
                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
                <div className="flex space-x-3">
                  <button onClick={() => setPreviewMode(false)} className="flex-1 py-3 border rounded-xl font-bold text-gray-600">Back</button>
                  <button 
                    onClick={() => {
                      if (modalType === 'create') handleCreateCard(cardTxnId);
                      else if (modalType === 'add' || modalType === 'bulk-add') handleAddTokens(addPaymentMethod === 'CASH' ? null : addCardTxnId);
                      else if (modalType === 'refund') handleRefund(null);
                      else if (modalType === 'replace') handleReplaceCard();
                    }}
                    className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold shadow-lg"
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Undo Toast */}
      {undoState && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] bg-gray-900 text-white px-6 py-3 rounded-full shadow-2xl flex items-center space-x-4 animate-in slide-in-from-bottom-10">
          <span>Action completed.</span>
          <button onClick={handleUndo} className="text-indigo-400 font-bold hover:text-indigo-300">UNDO</button>
        </div>
      )}
    </div>
  );
};

export default TokenStorage;


