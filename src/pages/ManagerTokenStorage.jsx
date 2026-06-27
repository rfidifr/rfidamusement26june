import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Search, Plus, CreditCard, X, Trash2, RefreshCcw, Ban, CheckCircle } from 'lucide-react';
import CardDetailsPanel from '../components/CardDetailsPanel';
import { calculateBonusFromSettings, hasValid12DigitReference, normalizeReferenceDigits } from '../utils/cardPricing';

const ManagerTokenStorage = () => {
  const {
    inventory,
    transactions,
    updateCard,
    addCard,
    deleteCard,
    settings,
    addLog,
    addTransaction,
    createManagedCard,
    rechargeManagedCard,
    refundManagedCard,
    punchCard,
    removeManagedCard,
    replaceManagedCard,
    isBackendCard,
    user,
    machines
  } = useApp();
  const location = useLocation();
  const [searchTerm, setSearchTerm] = useState('');
  
  // Modal States
  const [modalType, setModalType] = useState(null); // 'staff', 'add', 'refund', 'create', 'replace'
  const [selectedCard, setSelectedCard] = useState(null);
  const [amount, setAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [newCardId, setNewCardId] = useState('');
  const [newCardName, setNewCardName] = useState('');
  const [newCardPhone, setNewCardPhone] = useState('');
  const [newCardBalance, setNewCardBalance] = useState('');
  const [newCardMembership, setNewCardMembership] = useState('MEMBER');
  const [newCardArcadeId, setNewCardArcadeId] = useState('');
  // Removed staff assignment from card register per request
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
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [refModalMode, setRefModalMode] = useState(null);
  const [refInput, setRefInput] = useState('');
  const [refError, setRefError] = useState('');
  const [activeCardId, setActiveCardId] = useState(null);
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
    if (inventory.some((c) => c.id === normalizedCardId)) {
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
      addLog('SUCCESS', `Staff card issued: ${normalizedCardId} to ${normalizedName}.`, 'Inventory');
      closeModal();
    } catch (apiError) {
      setError(apiError.message || 'Unable to issue staff card');
    }
  };

  // Undo Timer
  React.useEffect(() => {
    let timer;
    if (undoState) {
      timer = setTimeout(() => setUndoState(null), 20000);
    }
    return () => clearTimeout(timer);
  }, [undoState]);

  // Handle Navigation State for Modal Opening
  React.useEffect(() => {
    if (location.state?.openModal) {
      openModal('create');
    }
  }, [location]);

  // Keyboard Shortcuts (Only Esc needed locally, Alt+N is global)
  React.useEffect(() => {
    const handleKeyDown = (e) => {
      // Esc to close modal
      if (e.key === 'Escape' && modalType) {
        closeModal();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalType]);

  const filteredInventory = inventory.filter(card => 
    card.id.toLowerCase().includes(searchTerm.toLowerCase())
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
    // Don't clear selectedCards here to allow retrying if needed, 
    // but usually we might want to keep selection until action is done.
  };

  const toggleSelectAll = () => {
    if (selectedCards.length === filteredInventory.length) {
      setSelectedCards([]);
    } else {
      setSelectedCards(filteredInventory.map(c => c.id));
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
    
    if (type === 'DELETE') {
      addCard(data); // Restore deleted card
    } else if (type === 'REFUND' || type === 'STATUS_CHANGE') {
      updateCard(data); // Revert to original state
    }
    
    setUndoState(null);
  };

  // --- Actions ---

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
        if (card) updateCard({ ...card, balance: card.balance + val });
      });
      addLog('INFO', `Bulk recharge: Paid ${paidAmount} | Bonus ${bonus} | Final +${val} tokens per card for ${selectedCards.length} cards | Payment: ${addPaymentMethod} | Ref: ${paymentRef || 'N/A'}`, 'Inventory');
      selectedCards.forEach(id => {
        const card = inventory.find(c => c.id === id);
        if (card) {
          addTransaction({
            id: `TX-${Date.now()}-${id}`,
            time: new Date().toLocaleTimeString(),
            cardId: card.id,
            type: 'CREDIT',
            amount: val,
            terminal: 'Admin Bulk Recharge',
            status: 'SUCCESS',
            paymentMethod: addPaymentMethod,
            paymentRef: addPaymentMethod === 'CASH' ? null : digits
          });
        }
      });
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
        token_balance: newTokenBalance
      });
      addLog('INFO', `Recharge: Card ${selectedCard.id} | Paid: ${paidAmount} | Bonus: ${bonus} | Added: +${finalBalance} | New Balance: ${newBalance} | Payment: ${addPaymentMethod} | Ref: ${paymentRef || 'N/A'}`, 'Inventory');
      addTransaction({
        id: `TX-${Date.now()}`,
        time: new Date().toLocaleTimeString(),
        cardId: selectedCard.id,
        type: 'CREDIT',
        amount: finalBalance,
        terminal: 'Admin Add Tokens',
        status: 'SUCCESS',
        paymentMethod: addPaymentMethod,
        paymentRef: addPaymentMethod === 'CASH' ? null : digits
      });
      closeModal();
    } catch (error) {
      setError(error.message || 'Unable to recharge this card');
    }
  };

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

    const originalCard = { ...selectedCard };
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
      setUndoState({ type: 'REFUND', data: originalCard });
    } catch (apiError) {
      setError(apiError.message || 'Unable to process refund');
      return;
    }

    addLog('WARNING', `Refund processed: Card ${selectedCard.id} | Amount: -${val} tokens | Refund Method: ${refundMethod} | Ref: ${paymentRef || 'N/A'}`, 'Inventory');
    addTransaction({
      id: `TX-${Date.now()}`,
      time: new Date().toLocaleTimeString(),
      cardId: selectedCard.id,
      type: 'DEBIT',
      amount: val,
      terminal: 'Admin Refund',
      status: 'SUCCESS',
      paymentMethod: refundMethod,
      paymentRef: paymentRef || null
    });
    closeModal();
  };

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
    if (inventory.some(c => c.id === normalizedCardId)) {
      setError('Card ID already exists');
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

    const { finalBalance, bonus, rule } = calculateBonusFromSettings(amount, settings);

    try {
      await createManagedCard({
        cardId: normalizedCardId,
        ownerName: normalizedName,
        contactNo: normalizedPhone,
        membership: newCardMembership || 'MEMBER',
        paymentType: createPaymentMethod,
        balance: inputAmount,
        token_balance: finalBalance,
        arcadeId: newCardArcadeId.trim()
      });
      const promoText = rule 
        ? (rule.bonusType === 'FIXED' ? `Promotional: +${bonus} tokens (Fixed)` : `Promotional: +${bonus} tokens (${rule.bonusValue}% of ${parseInt(amount)||0})`)
        : 'Promotional: None';
      addLog('SUCCESS', `Card registered: ${normalizedCardId} | Paid: ${parseInt(amount)||0} | Final: ${finalBalance} | Payment: ${createPaymentMethod} | Ref: ${digits} | ${promoText}`, 'Inventory');
      addTransaction({
        id: `TX-${Date.now()}`,
        time: new Date().toLocaleTimeString(),
        cardId: normalizedCardId,
        type: 'CREDIT',
        amount: finalBalance,
        terminal: 'Admin Register New Card',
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
      setError('New Card ID already exists in inventory');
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
          <p className="text-gray-500">Manage all RFID cards and balances.</p>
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

      {/* Stats Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-1 gap-4">
        <StatCard 
          title="Total Cards" 
          value={totalCards} 
          color="bg-blue-500" 
          icon={CreditCard} 
        />
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative max-w-md w-full">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input 
            type="text" 
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            placeholder="Search by Card ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* Bulk Actions Toolbar */}
      {selectedCards.length > 0 && (
        <div className="bg-indigo-900 text-white p-4 rounded-xl shadow-lg flex items-center justify-between animate-in fade-in slide-in-from-top-4">
          <div className="flex items-center space-x-4">
            <span className="font-bold text-lg">{selectedCards.length} Selected</span>
            <button onClick={() => setSelectedCards([])} className="text-gray-300 hover:text-white text-sm underline">Clear</button>
          </div>
          <div className="flex space-x-3">
            <button 
              onClick={() => openModal('bulk-add')}
              className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg font-bold flex items-center space-x-2 transition-colors"
            >
              <Plus size={18} /> <span>Recharge All</span>
            </button>
            <button 
              onClick={handleBulkBlock}
              className="bg-yellow-600 hover:bg-yellow-700 px-4 py-2 rounded-lg font-bold flex items-center space-x-2 transition-colors"
            >
              <Ban size={18} /> <span>Toggle Status</span>
            </button>
            <button 
              onClick={handleBulkDelete}
              className="bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg font-bold flex items-center space-x-2 transition-colors"
            >
              <Trash2 size={18} /> <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      {/* Unified Inventory Table */}
      <div className="bg-black text-white rounded-xl p-6 shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left border-b border-gray-800">
                <th className="pb-4 pl-4 w-10">
                  <input 
                    type="checkbox" 
                    checked={selectedCards.length === filteredInventory.length && filteredInventory.length > 0}
                    onChange={toggleSelectAll}
                    className="w-5 h-5 rounded border-gray-600 bg-gray-800 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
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
                    <td className="py-4 text-xl text-gray-200">{card.issuedTo || 'Guest'}</td>
                    <td className="py-4">
                      <span className={`px-3 py-1 rounded-full text-sm font-bold ${
                        card.membership === 'STAFF' 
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
                      <div className="flex items-center justify-end space-x-3">
                        <button 
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openModal('add', card);
                          }}
                          className="bg-blue-600 hover:bg-blue-700 text-white p-2 rounded-lg transition-colors"
                          title="Add Tokens"
                        >
                          <Plus size={18} />
                        </button>
                        <button 
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openModal('refund', card);
                          }}
                          className="bg-yellow-600 hover:bg-yellow-700 text-white p-2 rounded-lg transition-colors"
                          title="Refund / Deduct"
                        >
                          <RefreshCcw size={18} />
                        </button>
                        <button 
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openModal('replace', card);
                          }}
                          className="bg-purple-600 hover:bg-purple-700 text-white p-2 rounded-lg transition-colors"
                          title="Replace Lost Card"
                        >
                          <RefreshCcw size={18} className="rotate-90" />
                        </button>
                        <button 
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(card.id);
                          }}
                          className="bg-red-600 hover:bg-red-700 text-white p-2 rounded-lg transition-colors"
                          title="Delete Card"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          
          {filteredInventory.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              No cards found matching your search.
            </div>
          )}
        </div>
      </div>

      {activeCardId && (
        <CardDetailsPanel
          cardId={activeCardId}
          onClose={() => setActiveCardId(null)}
        />
      )}

      {/* --- Modals --- */}

      {modalType === 'staff' && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="text-xl font-bold text-gray-900">Issue Staff Card</h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>
            <div className="p-8 space-y-4">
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
                  className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                  placeholder="8-char ID (e.g. FB67HH99)"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Staff Name</label>
                <input
                  type="text"
                  value={newCardName}
                  onChange={(e) => setNewCardName(e.target.value)}
                  className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                  placeholder="Full name..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  maxLength={10}
                  value={newCardPhone}
                  onChange={(e) => setNewCardPhone(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                  placeholder="10-digit phone"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Free Card Taps (Balance)</label>
                <input
                  type="number"
                  value={newCardBalance}
                  onChange={(e) => setNewCardBalance(e.target.value)}
                  className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                  placeholder="Number of free taps..."
                />
              </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Arcade ID</label>
                  <input
                    type="text"
                    value={newCardArcadeId}
                    onChange={(e) => setNewCardArcadeId(e.target.value)}
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-purple-500 outline-none"
                    placeholder="Enter arcade ID"
                  />
                </div>
              {error && <p className="text-red-500 text-sm">{error}</p>}
              <button
                onClick={handleIssueStaffCard}
                className="w-full bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-xl font-bold"
              >
                Issue Staff Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Tokens Modal */}
      {(modalType === 'add' || modalType === 'bulk-add') && (selectedCard || modalType === 'bulk-add') && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <div>
                <h3 className="text-xl font-bold text-gray-900">
                  {modalType === 'bulk-add' ? 'Bulk Add Tokens' : 'Add Tokens'}
                </h3>
                <p className="text-sm text-gray-500">
                  {modalType === 'bulk-add' ? `${selectedCards.length} Cards Selected` : `Card: ${selectedCard.id}`}
                </p>
              </div>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>
            
            {!previewMode ? (
              <div className="p-8 space-y-4">
                {modalType !== 'bulk-add' && (
                  <>
                    {renderUidBox('Card UID', selectedCard?.id)}
                    <div className="flex justify-between p-4 bg-blue-50 rounded-xl border border-blue-100">
                      <span className="text-gray-600 font-medium">Current Balance</span>
                      <span className="text-2xl font-bold text-blue-700">{selectedCard.balance}</span>
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Amount to Add</label>
                  <input 
                    type="number" 
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-lg"
                    placeholder="0"
                    autoFocus
                  />
                  {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Payment Type</label>
                  <div className="flex space-x-3">
                    {['CASH', 'UPI', 'CARD'].map(method => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setAddPaymentMethod(method)}
                        className={`flex-1 px-4 py-2 rounded-xl border text-sm font-semibold ${
                          addPaymentMethod === method
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>
                {addPaymentMethod !== 'CASH' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {addPaymentMethod === 'CARD' ? 'Card Transaction ID (12 digits)' : 'UPI Reference (12 digits)'}
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={addCardTxnId}
                      onChange={(e) => {
                        const val = normalizeReferenceDigits(e.target.value);
                        setAddCardTxnId(val);
                      }}
                      className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                      placeholder="123456789012"
                    />
                  </div>
                )}
                <button 
                  onClick={() => handleAddTokens(null)}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold flex items-center justify-center space-x-2"
                >
                  <Plus size={20} /> <span>Review Transaction</span>
                </button>
              </div>
            ) : (
              <div className="p-8 space-y-4">
                <div className="bg-gray-50 p-4 rounded-xl space-y-3 border border-gray-200">
                  <h4 className="font-semibold text-gray-900 border-b pb-2">Receipt Preview</h4>
                  {modalType === 'bulk-add' ? (
                     <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Action:</span>
                        <span className="font-medium">Bulk Recharge ({selectedCards.length} cards)</span>
                     </div>
                  ) : (
                     <>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Card ID:</span>
                        <span className="font-mono font-medium">{selectedCard.id}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Current Balance:</span>
                        <span className="font-medium">{selectedCard.balance}</span>
                      </div>
                     </>
                  )}
                  <div className="flex justify-between text-sm text-blue-600 font-bold">
                    <span>Adding:</span>
                    <span>+{amount}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Payment Type:</span>
                    <span className="font-medium">{addPaymentMethod}</span>
                  </div>
                  {modalType !== 'bulk-add' && (
                    <div className="border-t pt-2 mt-2 flex justify-between items-center">
                      <span className="text-gray-800 font-semibold">New Balance</span>
                      <span className="text-xl font-bold text-blue-700">{selectedCard.balance + parseInt(amount || 0)}</span>
                    </div>
                  )}
                </div>
                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
                <div className="flex space-x-3">
                  <button 
                    onClick={() => setPreviewMode(false)}
                    className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 font-medium"
                  >
                    Back
                  </button>
                  <button 
                    onClick={() => {
                      if (addPaymentMethod !== 'CASH') {
                        const digits = (addCardTxnId || '').replace(/\D/g, '');
                        if (digits.length !== 12) {
                          setError(addPaymentMethod === 'CARD' ? 'Card transaction ID must be 12 digits' : 'UPI reference must be 12 digits');
                          return;
                        }
                        handleAddTokens(digits);
                        return;
                      }
                      handleAddTokens(null);
                    }}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold shadow-md"
                  >
                    Confirm Add
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {modalType === 'refund' && selectedCard && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Refund / Deduct</h3>
                <p className="text-sm text-gray-500">Card: {selectedCard.id}</p>
              </div>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>
            
            {!previewMode ? (
              <div className="p-8 space-y-4">
                {renderUidBox('Card UID', selectedCard?.id)}
                <div className="flex justify-between p-4 bg-yellow-50 rounded-xl border border-yellow-100">
                  <span className="text-gray-600 font-medium">Current Balance</span>
                  <span className="text-2xl font-bold text-yellow-700">{selectedCard.balance}</span>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Amount to Refund</label>
                  <input 
                    type="number" 
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-yellow-500 outline-none text-lg"
                    placeholder="0"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Refund Reason</label>
                  <input 
                    type="text" 
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-yellow-500 outline-none"
                    placeholder="e.g. Lost tokens, Machine error"
                  />
                  {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
                </div>
                <button 
                  onClick={() => handleRefund(null)}
                  className="w-full bg-yellow-600 hover:bg-yellow-700 text-white py-3 rounded-xl font-bold flex items-center justify-center space-x-2"
                >
                  <RefreshCcw size={20} /> <span>Review Refund</span>
                </button>
              </div>
            ) : (
              <div className="p-8 space-y-4">
                <div className="bg-gray-50 p-4 rounded-xl space-y-3 border border-gray-200">
                  <h4 className="font-semibold text-gray-900 border-b pb-2">Receipt Preview</h4>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Card ID:</span>
                    <span className="font-mono font-medium">{selectedCard.id}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Current Balance:</span>
                    <span className="font-medium">{selectedCard.balance}</span>
                  </div>
                  <div className="flex justify-between text-sm text-red-600 font-bold">
                    <span>Refunding:</span>
                    <span>-{amount}</span>
                  </div>
                  <div className="flex justify-between text-sm italic text-gray-500">
                    <span>Reason:</span>
                    <span>{refundReason}</span>
                  </div>
                  <div className="border-t pt-2 mt-2 flex justify-between items-center">
                    <span className="text-gray-800 font-semibold">New Balance</span>
                    <span className="text-xl font-bold text-yellow-700">{selectedCard.balance - parseInt(amount || 0)}</span>
                  </div>
                </div>
                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
                <div className="flex space-x-3">
                  <button 
                    onClick={() => setPreviewMode(false)}
                    className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 font-medium"
                  >
                    Back
                  </button>
                  <button 
                    onClick={() => handleRefund(null)}
                    className="flex-1 bg-yellow-600 hover:bg-yellow-700 text-white py-3 rounded-xl font-bold shadow-md"
                  >
                    Confirm Refund
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Card Modal */}
      {modalType === 'create' && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-start justify-center overflow-y-auto z-50 p-4 py-8">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="text-xl font-bold text-gray-900">Register New Card</h3>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>
            
            {!previewMode ? (
              <div className="p-8 space-y-4">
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
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                    placeholder="e.g. FB67HH99"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Holder Name</label>
                  <input 
                    type="text" 
                    value={newCardName}
                    onChange={(e) => setNewCardName(e.target.value)}
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    placeholder="e.g. John Doe"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number (10 digits)</label>
                  <input 
                    type="tel" 
                    maxLength="10"
                    value={newCardPhone}
                    onChange={(e) => setNewCardPhone(e.target.value.replace(new RegExp('\\\\D','g'), ''))}
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                    placeholder="e.g. 9876543210"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Arcade ID</label>
                  <input
                    type="text"
                    value={newCardArcadeId}
                    onChange={(e) => setNewCardArcadeId(e.target.value)}
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    placeholder="Enter arcade ID"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Membership</label>
                  <select
                    value={newCardMembership}
                    onChange={(e) => setNewCardMembership(e.target.value)}
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="MEMBER">Member</option>
                    <option value="VIP">VIP</option>
                  </select>
                </div>
                {/* Staff assignment removed */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Initial Balance</label>
                  <input 
                    type="number" 
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    placeholder="0"
                  />
                  {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Payment Type</label>
                  <div className="flex space-x-3">
                    {['CASH', 'UPI', 'CARD'].map(method => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setCreatePaymentMethod(method)}
                        className={`flex-1 px-4 py-2 rounded-xl border text-sm font-semibold ${
                          createPaymentMethod === method
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        {method}
                      </button>
                    ))}
                  </div>
                </div>
                {createPaymentMethod !== 'CASH' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {createPaymentMethod === 'CARD' ? 'Card Transaction ID (12 digits)' : 'UPI Reference (12 digits)'}
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none font-mono"
                      placeholder="123456789012"
                      value={cardTxnId}
                      onChange={(e) => {
                        const val = normalizeReferenceDigits(e.target.value);
                        setCardTxnId(val);
                      }}
                    />
                  </div>
                )}
                <div className="flex space-x-3">
                  <button 
                    onClick={() => setPreviewMode(true)}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl font-bold shadow-md"
                  >
                    Review Details
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-8 space-y-4">
                <div className="bg-gray-50 p-4 rounded-xl space-y-3 border border-gray-200">
                  <h4 className="font-semibold text-gray-900 border-b pb-2">Receipt Preview</h4>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Card ID:</span>
                    <span className="font-mono font-medium">{newCardId}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Holder:</span>
                    <span className="font-medium">{newCardName || 'New Guest'}</span>
                  </div>
                  {newCardPhone && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Phone:</span>
                      <span className="font-mono">{newCardPhone}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Membership:</span>
                    <span className="font-medium">{newCardMembership}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Payment Type:</span>
                    <span className="font-medium">{createPaymentMethod}</span>
                  </div>
                  <div className="border-t pt-2 mt-2 flex justify-between items-center">
                    <span className="text-gray-800 font-semibold">Initial Balance</span>
                    <span className="text-xl font-bold text-indigo-700">{amount || 0}</span>
                  </div>
                </div>
                {error && <p className="text-sm text-red-500 text-center">{error}</p>}
                <div className="flex space-x-3">
                  <button 
                    onClick={() => setPreviewMode(false)}
                    className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 font-medium"
                  >
                    Back
                  </button>
                  <button 
                    onClick={() => {
                      handleCreateCard(cardTxnId);
                    }}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl font-bold shadow-md"
                  >
                    Confirm Register
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Replace Card Modal */}
      {modalType === 'replace' && selectedCard && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-200">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Replace Lost Card</h3>
                <p className="text-sm text-gray-500">Original Card: {selectedCard.id}</p>
              </div>
              <button onClick={closeModal} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>
            
            {!previewMode ? (
              <div className="p-8 space-y-4">
                <div className="bg-purple-50 p-4 rounded-xl border border-purple-100 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Current Balance:</span>
                    <span className="font-bold text-purple-700">{selectedCard.balance} Tokens</span>
                  </div>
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
                    className="w-full px-4 py-3 border rounded-xl focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                    placeholder="8-char ID (e.g. FB67HH99)"
                    autoFocus
                  />
                  {error && <p className="text-red-500 text-sm mt-1">{error}</p>}
                </div>
                {renderUidBox('New Card UID', replacementCardId)}

                <div className="text-xs text-gray-500 bg-gray-50 p-3 rounded-lg border border-gray-100 italic">
                  Note: The old card will be permanently blocked and its balance will be transferred to the new card.
                </div>

                <button 
                  onClick={handleReplaceCard}
                  className="w-full bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-xl font-bold flex items-center justify-center space-x-2"
                >
                  <RefreshCcw size={20} /> <span>Review Replacement</span>
                </button>
              </div>
            ) : (
              <div className="p-8 space-y-4">
                <div className="bg-gray-50 p-4 rounded-xl space-y-3 border border-gray-200">
                  <h4 className="font-semibold text-gray-900 border-b pb-2 text-center">Transfer Confirmation</h4>
                  
                  <div className="flex flex-col items-center py-4 space-y-4">
                    <div className="text-center">
                      <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Deactivating</p>
                      <p className="font-mono font-bold text-red-600">{selectedCard.id}</p>
                    </div>
                    
                    <div className="bg-gray-200 h-12 w-0.5 relative">
                      <RefreshCcw className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-gray-400 bg-gray-50 p-1 rounded-full" size={24} />
                    </div>

                    <div className="text-center">
                      <p className="text-xs text-gray-500 uppercase font-bold tracking-wider">Activating New</p>
                      <p className="font-mono font-bold text-green-600">{replacementCardId}</p>
                    </div>
                  </div>

                  <div className="border-t pt-2 mt-2 space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Balance Transferred:</span>
                      <span className="font-bold">{selectedCard.balance} Tokens</span>
                    </div>
                  </div>
                </div>
                <div className="flex space-x-3">
                  <button 
                    onClick={() => setPreviewMode(false)}
                    className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 font-medium"
                  >
                    Back
                  </button>
                  <button 
                    onClick={handleReplaceCard}
                    className="flex-1 bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-xl font-bold shadow-md"
                  >
                    Confirm & Transfer
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {refModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
            <div className="p-6 border-b border-gray-100">
              <h3 className="text-lg font-bold text-gray-900">
                {refModalMode === 'ADMIN_RECHARGE' ? 'Enter Payment Reference' : 'Enter Payment Reference'}
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                Enter 12-digit UTR / transaction ID.
              </p>
            </div>
            <div className="p-6 space-y-4">
              <input
                type="text"
                maxLength={12}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none font-mono"
                placeholder="123456789012"
                value={refInput}
                onChange={(e) => {
                  const val = normalizeReferenceDigits(e.target.value);
                  setRefInput(val);
                  setRefError('');
                }}
              />
              {refError && <p className="text-sm text-red-500">{refError}</p>}
              <div className="flex space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRefModalOpen(false);
                    setRefModalMode(null);
                    setRefInput('');
                    setRefError('');
                  }}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const digits = (refInput || '').replace(/\D/g, '');
                    if (digits.length !== 12) {
                      setRefError('Please enter a valid 12-digit reference number');
                      return;
                    }
                    if (refModalMode === 'ADMIN_RECHARGE') {
                      handleAddTokens(digits);
                    }
                    setRefModalOpen(false);
                    setRefModalMode(null);
                    setRefInput('');
                    setRefError('');
                  }}
                  className="flex-1 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold shadow-sm"
                >
                  Save & Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Undo Banner */}
      {undoState && (
        <div className="fixed bottom-6 right-6 bg-gray-900 text-white px-6 py-4 rounded-lg shadow-2xl flex items-center space-x-4 animate-slide-up z-50 border border-gray-700">
          <div>
            <p className="font-bold text-sm">Action Completed</p>
            <p className="text-xs text-gray-400">Undo available for 20s</p>
          </div>
          <button 
            onClick={handleUndo}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded text-sm font-bold transition-colors"
          >
            Undo
          </button>
          <button onClick={() => setUndoState(null)} className="text-gray-500 hover:text-white">
            <X size={18} />
          </button>
        </div>
      )}
    </div>
  );
};

export default ManagerTokenStorage;


