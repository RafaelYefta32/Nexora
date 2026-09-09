package controllers

import (
	// "time"
	"example.com/pkm-app/config"
	"example.com/pkm-app/models"
	"net/http"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// get all folders for "Folders" page for authenticated user (for testing only)
func GetFolders(c *gin.Context){
	var folders []models.Folder

	userID := c.Query("user_id")

    if userID == "" {
        c.JSON(http.StatusBadRequest, gin.H{
            "error": "user_id wajib diisi",
        })
        return
    }

	if err := config.DB.Find(&folders, "user_id = ?", userID).Error; err != nil{
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	
	c.JSON(http.StatusOK, gin.H{"folders": folders})
}

func preloadFolder(db *gorm.DB, folder *models.Folder) error {
    if err := db.
        Where("parent_id = ?", folder.ID).
        Find(&folder.Children).Error; err != nil {
        return err
    }

    if err := db.
        Where("folder_id = ?", folder.ID).
        Find(&folder.Notes).Error; err != nil {
        return err
    }

    for i := range folder.Children {
        if err := preloadFolder(db, &folder.Children[i]); err != nil {
            return err
        }
    }

    return nil
}

// get data for specified folder chosen
func GetFolderbyId(c *gin.Context){
	var folder models.Folder
	paramsId := c.Param("id")

	if folderData := config.DB.First(&folder, "id = ?", paramsId).Error; folderData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Folder tidak ditemukan",
		})
		return
	}

	if err := preloadFolder(config.DB, &folder); err != nil {
        c.JSON(http.StatusInternalServerError, gin.H{
            "error": err.Error(),
        })
        return
    }

	c.JSON(http.StatusOK, gin.H{
		"data": folder,
	})
}

// create new folder 
func CreateFolder(c *gin.Context){
	var folder models.Folder

	if err := c.ShouldBindJSON(&folder); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := config.DB.Create(&folder).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Folder berhasil dibuat",
		"folder":    folder,
	})
}

// update specified folder data
func UpdateFolder(c *gin.Context){
	var folder models.Folder
	paramsId := c.Param("id")

	if folderData := config.DB.First(&folder, "id = ?", paramsId).Error; folderData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Folder tidak ditemukan",
		})
		return
	}

	var input models.Folder
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	config.DB.Model(&folder).Updates(&input)
	c.JSON(http.StatusOK, gin.H{
		"message": "Folder berhasil diupdate",
		"folder": folder,
	})
}

func DeleteFolder(c *gin.Context){
	var folder models.Folder
	paramsId := c.Param("id")

	if err := config.DB.First(&folder, "id = ?", paramsId).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Folder tidak ditemukan",
		})
		return
	}

	var notes []models.Note
	config.DB.Model(&notes).Where("folder_id = ?",paramsId).Update("folder_id", nil)

	if folderData := config.DB.First(&folder, "id = ?", paramsId).Error; folderData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Folder tidak ditemukan",
		})
		return
	}

	config.DB.Unscoped().Delete(&folder)
	c.JSON(http.StatusOK, gin.H{
		"message": "Folder berhasil dihapus",
	})
}

