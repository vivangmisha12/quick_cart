const Banner = require('../models/Banner');
const cloudinary = require('../utils/cloudinary');
const fs = require('fs/promises');
const { getOrSet, invalidatePrefix } = require('../utils/memoryCache');

const BANNER_CACHE_TTL_MS = 120 * 1000; // 2 minutes
const invalidateBannersCache = () => invalidatePrefix('banners:');

const uploadBannerToCloudinary = async (file) => {
  if (!file) return '';
  try {
    const res = await cloudinary.uploader.upload(file.path, {
      folder: 'progicart/banners',
    });
    return res?.secure_url || '';
  } catch (err) {
    console.error('Banner Cloudinary upload failed:', err.message);
    throw new Error('Cloudinary upload failed: ' + err.message);
  } finally {
    if (file?.path) {
      await fs.unlink(file.path).catch(() => {});
    }
  }
};

exports.getAllBanners = async (req, res) => {
  try {
    const banners = await getOrSet('banners:all', BANNER_CACHE_TTL_MS, () =>
      Banner.find().sort({ createdAt: -1 }).lean()
    );
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    res.json(banners);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching banners', error: error.message });
  }
};

exports.getActiveBanners = async (req, res) => {
  try {
    const banners = await getOrSet('banners:active', BANNER_CACHE_TTL_MS, () =>
      Banner.find({ isActive: true }).sort({ createdAt: -1 }).lean()
    );
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    res.json(banners);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching active banners', error: error.message });
  }
};

exports.createBanner = async (req, res) => {
  try {
    const { title, subtitle, cta, link, bg, type, isActive } = req.body;
    let imageUrl = '';

    if (req.files && req.files.length > 0) {
      imageUrl = await uploadBannerToCloudinary(req.files[0]);
    } else if (req.file) {
      imageUrl = await uploadBannerToCloudinary(req.file);
    }

    const newBanner = new Banner({
      title,
      subtitle,
      cta,
      link,
      bg,
      type,
      isActive: isActive === 'true' || isActive === true,
      image: imageUrl
    });

    await newBanner.save();
    invalidateBannersCache();
    res.status(201).json(newBanner);
  } catch (error) {
    res.status(500).json({ message: 'Error creating banner', error: error.message });
  }
};

exports.updateBanner = async (req, res) => {
  try {
    const { title, subtitle, cta, link, bg, type, isActive } = req.body;
    const banner = await Banner.findById(req.params.id);

    if (!banner) {
      return res.status(404).json({ message: 'Banner not found' });
    }

    banner.title = title || banner.title;
    banner.subtitle = subtitle !== undefined ? subtitle : banner.subtitle;
    banner.cta = cta || banner.cta;
    banner.link = link || banner.link;
    banner.bg = bg || banner.bg;
    banner.type = type || banner.type;
    if (isActive !== undefined) banner.isActive = isActive === 'true' || isActive === true;

    if (req.files && req.files.length > 0) {
      banner.image = await uploadBannerToCloudinary(req.files[0]);
    } else if (req.file) {
      banner.image = await uploadBannerToCloudinary(req.file);
    }

    await banner.save();
    invalidateBannersCache();
    res.json(banner);
  } catch (error) {
    res.status(500).json({ message: 'Error updating banner', error: error.message });
  }
};

exports.deleteBanner = async (req, res) => {
  try {
    const banner = await Banner.findById(req.params.id);
    if (!banner) {
      return res.status(404).json({ message: 'Banner not found' });
    }

    await banner.deleteOne();
    invalidateBannersCache();
    res.json({ message: 'Banner deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting banner', error: error.message });
  }
};
