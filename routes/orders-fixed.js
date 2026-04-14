const express = require('express');
const { authenticateToken, isAdmin } = require('../middleware/auth');

module.exports = function(supabase) {
  const router = express.Router();

  // POST a new order (allow guest checkout)
  router.post('/', async (req, res) => {
    try {
      const { customer, items, total } = req.body;
      
      // Basic validation
      if (!customer || !items || !total) {
        return res.status(400).json({ message: 'Missing order details' });
      }

      // Create order (Always starts as 'pending' for security)
      const { data, error: orderError } = await supabase
        .from('orders')
        .insert({
          customer_name: customer.name,
          customer_phone: customer.phone,
          customer_email: customer.email || '',
          address: customer.address,
          city: customer.city || '',
          items: items,
          total: total,
          status: 'pending', // Override status to 'pending' for public creation
        })
        .select()
        .single();

      if (orderError) throw orderError;

      // Update stock
      for (const item of items) {
        try {
          const { data: product } = await supabase
            .from('products')
            .select('stock_quantity')
            .eq('id', item.id)
            .single();
            
          if (product && product.stock_quantity >= item.quantity) {
            const newStock = product.stock_quantity - item.quantity;
            await supabase
              .from('products')
              .update({ stock_quantity: newStock })
              .eq('id', item.id);
          }
        } catch (stockErr) {
          console.error(`Stock update failed for product ${item.id}:`, stockErr.message);
        }
      }

      res.status(201).json(data);
    } catch (error) {
      console.error('Error creating order:', error);
      res.status(500).json({ message: 'Error creating order', error: error.message });
    }
  });

  // GET all orders (admin only)
  router.get('/', authenticateToken, isAdmin, async (req, res) => {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      res.json(data);
    } catch (error) {
      res.status(500).json({ message: 'Error fetching orders', error: error.message });
    }
  });

  // PATCH to update order status (admin only)
  router.patch('/:id/status', authenticateToken, isAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { status } = req.body;

      const validStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
      if (!status || !validStatuses.includes(status)) {
        return res.status(400).json({ message: 'Invalid or missing status' });
      }

      const { data, error } = await supabase
        .from('orders')
        .update({ status })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      res.json(data);
    } catch (error) {
      res.status(500).json({ message: 'Error updating order status', error: error.message });
    }
  });

  // DELETE an order (admin only)
  router.delete('/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { error } = await supabase.from('orders').delete().eq('id', id);

      if (error) throw error;

      res.json({ message: 'Order deleted successfully', id });
    } catch (error) {
      res.status(500).json({ message: 'Error deleting order', error: error.message });
    }
  });

  return router;
};

